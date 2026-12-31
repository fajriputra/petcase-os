import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { normalizeIndonesianPhone } from '../../common/utils/phone-normalize.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CUSTOMER_CODE_PREFIX, CUSTOMER_DOC_TYPE } from './customers.constants';
import type {
  CreateCustomerDto,
  ListCustomersQueryDto,
  PseudonymizeCustomerDto,
  UpdateCustomerDto,
} from './customers.dto';
import { mapCustomerRow } from './customers.helpers';
import type {
  CustomerAddressView,
  CustomerContactView,
  CustomerDbRow,
  CustomerListResponse,
  CustomerPetSummary,
  CustomerView,
  GetByIdQueryRow,
  GetByIdQueryRow2,
  ListPetsQueryRow,
  PseudonymizeQueryRow,
  SoftDeleteQueryRow,
  UpdateQueryRow,
} from './customers.types';
import {
  CREATE_INSERT_CUSTOMERS_SQL,
  FIND_VERIFIED_PORTAL_USERS_BY_CONTACT_SQL,
  GET_BY_ID_SELECT_CUSTOMERS_SQL,
  GET_BY_ID_SELECT_CUSTOMER_ADDRESSES_SQL,
  GET_BY_ID_SELECT_CUSTOMER_CONTACTS_SQL,
  LIST_PETS_SELECT_CUSTOMERS_SQL,
  LIST_PETS_SELECT_PET_OWNERS_SQL,
  PSEUDONYMIZE_DELETE_CUSTOMER_ADDRESSES_SQL,
  PSEUDONYMIZE_DELETE_CUSTOMER_CONTACTS_SQL,
  PSEUDONYMIZE_SELECT_CUSTOMERS_SQL,
  PSEUDONYMIZE_UPDATE_CUSTOMERS_SQL,
  REPLACE_ADDRESSES_IN_TX_INSERT_CUSTOMER_ADDRESSES_SQL,
  REPLACE_CONTACTS_IN_TX_INSERT_CUSTOMER_CONTACTS_SQL,
  SOFT_DELETE_UPDATE_CUSTOMERS_SQL,
  UPDATE_SELECT_CUSTOMERS_SQL,
  buildCountCustomersSql,
  buildListSELECTPetOwnersSql,
  buildUpdateUPDATECustomersSql,
} from './customers.queries';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly audit: AuditService,
  ) {}

  async list(
    auth: AuthContext,
    query: ListCustomersQueryDto,
  ): Promise<CustomerListResponse | EnvelopedPayload<CustomerListResponse>> {
    const orgId = auth.organizationId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    const rawLimit = Number(query.limit ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 25;
    const sortBy = query.sort === 'full_name' ? 'full_name' : 'created_at';

    let cursorVal: string | null = null;
    let cursorId: string | null = null;
    if (query.cursor && !pag.requested) {
      try {
        const parsed = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')) as {
          v?: string;
          id?: string;
        };
        if (parsed.v && parsed.id) {
          cursorVal = parsed.v;
          cursorId = parsed.id;
        }
      } catch {
        // abaikan cursor tidak valid
      }
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['c.organization_id = $1', 'c.deleted_at IS NULL'];
      const params: unknown[] = [orgId];
      let idx = 2;

      if (query.is_active === 'true' || query.is_active === 'false') {
        conditions.push(`c.is_active = $${idx++}`);
        params.push(query.is_active === 'true');
      }

      if (query.has_pets === 'true' || query.has_pets === '1') {
        conditions.push(
          `EXISTS (
            SELECT 1 FROM pet_owners po
            JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
            WHERE po.organization_id = c.organization_id
              AND po.customer_id = c.id
              AND po.valid_until IS NULL
              AND p.deleted_at IS NULL
          )`,
        );
      }

      if (query.search?.trim()) {
        const like = `%${query.search.trim()}%`;
        conditions.push(
          `(c.full_name ILIKE $${idx} OR COALESCE(c.phone, '') ILIKE $${idx} OR COALESCE(c.email, '') ILIKE $${idx} OR c.code ILIKE $${idx})`,
        );
        params.push(like);
        idx++;
      }

      const orderClause =
        sortBy === 'full_name' ? 'c.full_name ASC, c.id ASC' : 'c.created_at DESC, c.id DESC';

      if (pag.requested) {
        const whereClause = conditions.join(' AND ');
        const countRes = await client.query<{ total: number }>(
          buildCountCustomersSql(whereClause),
          params,
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
        const safePage = Math.min(pag.page, totalPages);
        const safeOffset = (safePage - 1) * pag.pageSize;

        const res = await client.query<CustomerDbRow>(
          buildListSELECTPetOwnersSql(whereClause, orderClause, idx, idx + 1),
          [...params, pag.pageSize, safeOffset],
        );
        const items = res.rows.map(mapCustomerRow);
        return envelopedPaginated(
          { items, next_cursor: null, has_more: safePage < totalPages },
          safePage,
          pag.pageSize,
          total,
        );
      }

      if (cursorVal && cursorId) {
        if (sortBy === 'full_name') {
          conditions.push(`(c.full_name, c.id) > ($${idx++}, $${idx++}::uuid)`);
          params.push(cursorVal, cursorId);
        } else {
          conditions.push(`(c.created_at, c.id) < ($${idx++}::timestamptz, $${idx++}::uuid)`);
          params.push(cursorVal, cursorId);
        }
      }

      params.push(limit + 1);
      const res = await client.query<CustomerDbRow>(
        buildListSELECTPetOwnersSql(conditions.join(' AND '), orderClause, idx),
        params,
      );

      const hasMore = res.rows.length > limit;
      const sliced = hasMore ? res.rows.slice(0, limit) : res.rows;
      const items = sliced.map(mapCustomerRow);
      const last = items[items.length - 1];
      const nextCursor =
        hasMore && last
          ? Buffer.from(
              JSON.stringify({
                v: sortBy === 'full_name' ? last.full_name : last.created_at,
                id: last.id,
              }),
            ).toString('base64url')
          : null;

      return { items, next_cursor: nextCursor, has_more: hasMore };
    });
  }

  async getById(
    auth: AuthContext,
    customerId: string,
    correlationId?: string,
  ): Promise<CustomerView> {
    const orgId = auth.organizationId as string;
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<CustomerDbRow>(GET_BY_ID_SELECT_CUSTOMERS_SQL, [
        customerId,
        orgId,
      ]);
      const row = res.rows[0];
      if (!row) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'customer.read',
          resourceType: 'CUSTOMER',
          resourceId: customerId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return null;
      }

      const contactsRes = await client.query<GetByIdQueryRow>(
        GET_BY_ID_SELECT_CUSTOMER_CONTACTS_SQL,
        [orgId, customerId],
      );

      const addressesRes = await client.query<GetByIdQueryRow2>(
        GET_BY_ID_SELECT_CUSTOMER_ADDRESSES_SQL,
        [orgId, customerId],
      );

      return {
        ...mapCustomerRow(row),
        contacts: contactsRes.rows as CustomerContactView[],
        addresses: addressesRes.rows as CustomerAddressView[],
      };
    });

    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pelanggan tidak ditemukan.',
      });
    }
    return result;
  }

  async create(
    auth: AuthContext,
    dto: CreateCustomerDto,
    correlationId?: string,
  ): Promise<CustomerView> {
    const orgId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: null,
        documentType: CUSTOMER_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: CUSTOMER_CODE_PREFIX,
      });

      const cleanEmail = dto.email ? dto.email.trim().toLowerCase() : null;
      const cleanPhone = dto.phone ? dto.phone.trim() : null;
      const normalizedPhone = normalizeIndonesianPhone(cleanPhone);

      let matchedPortalUserId: string | null = null;
      if (cleanEmail || normalizedPhone) {
        const matchedUsers = await client.query<{ id: string }>(
          FIND_VERIFIED_PORTAL_USERS_BY_CONTACT_SQL,
          [cleanEmail, normalizedPhone],
        );
        if (matchedUsers.rows.length === 1) {
          matchedPortalUserId = matchedUsers.rows[0]!.id;
        }
      }

      const res = await client.query<CustomerDbRow>(CREATE_INSERT_CUSTOMERS_SQL, [
        orgId,
        seq.formattedCode,
        dto.full_name.trim(),
        cleanEmail,
        cleanPhone,
        dto.notes ? dto.notes.trim() : null,
        matchedPortalUserId,
      ]);

      const created = res.rows[0]!;
      const contacts = await this.replaceContactsInTx(client, orgId, created.id, dto.contacts);
      const addresses = await this.replaceAddressesInTx(client, orgId, created.id, dto.addresses);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'customer.created',
        resourceType: 'CUSTOMER',
        resourceId: created.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { code: created.code },
      });

      return {
        ...mapCustomerRow(created),
        contacts,
        addresses,
      };
    });
  }

  async update(
    auth: AuthContext,
    customerId: string,
    dto: UpdateCustomerDto,
    correlationId?: string,
  ): Promise<CustomerView> {
    const orgId = auth.organizationId as string;

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<UpdateQueryRow>(UPDATE_SELECT_CUSTOMERS_SQL, [
        customerId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'customer.update',
          resourceType: 'CUSTOMER',
          resourceId: customerId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return null;
      }

      if (existing.is_pseudonymized) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Data pelanggan yang sudah dipseudonimisasi tidak dapat diubah.',
        });
      }

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [customerId, orgId];
      let idx = 3;

      if (dto.full_name !== undefined) {
        sets.push(`full_name = $${idx++}`);
        vals.push(dto.full_name.trim());
      }
      if (dto.email !== undefined) {
        sets.push(`email = $${idx++}`);
        vals.push(dto.email ? dto.email.trim().toLowerCase() : null);
      }
      if (dto.phone !== undefined) {
        sets.push(`phone = $${idx++}`);
        vals.push(dto.phone ? dto.phone.trim() : null);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes ? dto.notes.trim() : null);
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }

      const res = await client.query<CustomerDbRow>(
        buildUpdateUPDATECustomersSql(sets.join(', ')),
        vals,
      );

      let contacts: CustomerContactView[] | undefined;
      if (dto.contacts !== undefined) {
        contacts = await this.replaceContactsInTx(client, orgId, customerId, dto.contacts);
      }
      let addresses: CustomerAddressView[] | undefined;
      if (dto.addresses !== undefined) {
        addresses = await this.replaceAddressesInTx(client, orgId, customerId, dto.addresses);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'customer.updated',
        resourceType: 'CUSTOMER',
        resourceId: customerId,
        outcome: 'SUCCESS',
        correlationId,
      });

      const row = res.rows[0]!;
      return {
        ...mapCustomerRow(row),
        ...(contacts !== undefined ? { contacts } : {}),
        ...(addresses !== undefined ? { addresses } : {}),
      };
    });

    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pelanggan tidak ditemukan.',
      });
    }
    return updated;
  }

  async softDelete(
    auth: AuthContext,
    customerId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;

    const deleted = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<SoftDeleteQueryRow>(SOFT_DELETE_UPDATE_CUSTOMERS_SQL, [
        customerId,
        orgId,
      ]);
      if (!res.rows[0]) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'customer.delete',
          resourceType: 'CUSTOMER',
          resourceId: customerId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return false;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'customer.deleted',
        resourceType: 'CUSTOMER',
        resourceId: customerId,
        outcome: 'SUCCESS',
        correlationId,
      });
      return true;
    });

    if (!deleted) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pelanggan tidak ditemukan.',
      });
    }
    return { deleted: true, id: customerId };
  }

  async pseudonymize(
    auth: AuthContext,
    customerId: string,
    dto: PseudonymizeCustomerDto,
    correlationId?: string,
  ): Promise<CustomerView> {
    const orgId = auth.organizationId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<PseudonymizeQueryRow>(
        PSEUDONYMIZE_SELECT_CUSTOMERS_SQL,
        [customerId, orgId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'customer.pseudonymize',
          resourceType: 'CUSTOMER',
          resourceId: customerId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return null;
      }

      if (existing.is_pseudonymized) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Pelanggan sudah dipseudonimisasi sebelumnya.',
        });
      }

      const anonLabel = `Pelanggan Teranonimisasi (${existing.code})`;
      const res = await client.query<CustomerDbRow>(PSEUDONYMIZE_UPDATE_CUSTOMERS_SQL, [
        customerId,
        orgId,
        anonLabel,
      ]);

      await client.query(PSEUDONYMIZE_DELETE_CUSTOMER_CONTACTS_SQL, [orgId, customerId]);
      await client.query(PSEUDONYMIZE_DELETE_CUSTOMER_ADDRESSES_SQL, [orgId, customerId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'customer.pseudonymized',
        resourceType: 'CUSTOMER',
        resourceId: customerId,
        outcome: 'SUCCESS',
        reason: dto.reason.trim(),
        correlationId,
        metadata: { code: existing.code },
      });

      return mapCustomerRow(res.rows[0]!);
    });

    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pelanggan tidak ditemukan.',
      });
    }
    return result;
  }

  async listPets(
    auth: AuthContext,
    customerId: string,
    correlationId?: string,
  ): Promise<{ items: CustomerPetSummary[] }> {
    const orgId = auth.organizationId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const custRes = await client.query<SoftDeleteQueryRow>(LIST_PETS_SELECT_CUSTOMERS_SQL, [
        customerId,
        orgId,
      ]);
      if (!custRes.rows[0]) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'customer.pets.read',
          resourceType: 'CUSTOMER',
          resourceId: customerId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return null;
      }

      const res = await client.query<ListPetsQueryRow>(LIST_PETS_SELECT_PET_OWNERS_SQL, [
        orgId,
        customerId,
      ]);

      return res.rows.map((r) => ({
        pet_id: r.pet_id,
        name: r.name,
        species_id: r.species_id,
        species_name: r.species_name,
        breed_id: r.breed_id,
        breed_name: r.breed_name,
        gender: r.gender,
        microchip_no: r.microchip_no,
        relationship: r.relationship,
        is_primary: r.is_primary,
        valid_from: r.valid_from.toISOString(),
        valid_until: r.valid_until ? r.valid_until.toISOString() : null,
        deceased_at: r.deceased_at ? r.deceased_at.toISOString() : null,
      }));
    });

    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pelanggan tidak ditemukan.',
      });
    }
    return { items: result };
  }

  private async replaceContactsInTx(
    client: PoolClient,
    orgId: string,
    customerId: string,
    contacts?: CreateCustomerDto['contacts'],
  ): Promise<CustomerContactView[]> {
    if (!contacts) {
      return [];
    }
    await client.query(PSEUDONYMIZE_DELETE_CUSTOMER_CONTACTS_SQL, [orgId, customerId]);
    const out: CustomerContactView[] = [];
    for (const c of contacts) {
      const res = await client.query<CustomerContactView>(
        REPLACE_CONTACTS_IN_TX_INSERT_CUSTOMER_CONTACTS_SQL,
        [orgId, customerId, c.type, c.value.trim(), c.is_primary ?? false],
      );
      if (res.rows[0]) {
        out.push(res.rows[0]);
      }
    }
    return out;
  }

  private async replaceAddressesInTx(
    client: PoolClient,
    orgId: string,
    customerId: string,
    addresses?: CreateCustomerDto['addresses'],
  ): Promise<CustomerAddressView[]> {
    if (!addresses) {
      return [];
    }
    await client.query(PSEUDONYMIZE_DELETE_CUSTOMER_ADDRESSES_SQL, [orgId, customerId]);
    const out: CustomerAddressView[] = [];
    for (const a of addresses) {
      const res = await client.query<CustomerAddressView>(
        REPLACE_ADDRESSES_IN_TX_INSERT_CUSTOMER_ADDRESSES_SQL,
        [
          orgId,
          customerId,
          a.label ?? null,
          a.line1.trim(),
          a.line2?.trim() ?? null,
          a.city?.trim() ?? null,
          a.province?.trim() ?? null,
          a.postal_code?.trim() ?? null,
          a.country_code?.trim().toUpperCase() ?? 'ID',
          a.is_primary ?? false,
          a.district?.trim() ?? null,
          a.subdistrict?.trim() ?? null,
          a.biteship_area_id?.trim() ?? null,
        ],
      );
      if (res.rows[0]) {
        out.push(res.rows[0]);
      }
    }
    return out;
  }
}
