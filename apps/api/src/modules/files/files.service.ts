import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { OutboxService } from '../../common/outbox/outbox.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { ClamavScannerService } from './clamav-scanner.service';
import {
  ALLOWED_MIME_SET,
  CLINICAL_OWNER_RESOURCE_TYPES,
  DOWNLOAD_URL_TTL_SECONDS,
  MAX_FILE_SIZE_BYTES,
  MIME_TO_EXTENSION,
  UPLOAD_URL_TTL_SECONDS,
  detectMimeFromMagicBytes,
} from './files.constants';
import { stripImageMetadata } from './image-sanitizer.util';
import type { RequestUploadUrlDto } from './files.dto';
import { type FileAssetRow, mapFileAssetRow } from './files.helpers';
import {
  CONFIRM_FILE_ASSET_SQL,
  FIND_BRANCH_ACTIVE_SQL,
  FIND_ENCOUNTER_STATUS_SQL,
  FIND_FILE_FOR_CONFIRM_SQL,
  FIND_FILE_FOR_DELETE_SQL,
  FIND_FILE_FOR_DOWNLOAD_SQL,
  FIND_READY_FILE_OWNED_SQL,
  GENERATE_UUID_SQL,
  INSERT_FILE_ASSET_SQL,
  INSERT_FILE_MEDICAL_ACCESS_SQL,
  REJECT_FILE_ASSET_SQL,
  SOFT_DELETE_FILE_ASSET_SQL,
} from './files.queries';
import type {
  AssertReadyFileOwnedByOrgQueryRow,
  DownloadUrlResponse,
  FileAssetView,
  GetDownloadUrlQueryRow,
  RequestUploadUrlQueryRow,
  RequestUploadUrlQueryRow2,
  SoftDeleteQueryRow,
  UploadUrlResponse,
} from './files.types';

/**
 * Layanan Penyimpanan Berkas Privat S3-Compatible 3-Langkah (ADR-0007).
 */
@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly clamav: ClamavScannerService,
  ) {}

  async requestUploadUrl(
    auth: AuthContext,
    dto: RequestUploadUrlDto,
    correlationId?: string,
  ): Promise<UploadUrlResponse> {
    const organizationId = auth.organizationId as string;
    const mime = dto.declared_mime_type.trim().toLowerCase();

    if (!ALLOWED_MIME_SET.has(mime)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: `Tipe berkas '${mime}' tidak diizinkan. Gunakan PNG, JPEG, WEBP, atau PDF.`,
      });
    }

    if (dto.size_bytes <= 0 || dto.size_bytes > MAX_FILE_SIZE_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Ukuran berkas melebihi batas maksimum 25 MB.',
      });
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (dto.owner_resource_type === 'ENCOUNTER') {
        const encRes = await client.query<RequestUploadUrlQueryRow>(FIND_ENCOUNTER_STATUS_SQL, [
          dto.owner_resource_id,
          organizationId,
        ]);
        const enc = encRes.rows[0];
        if (!enc) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kunjungan klinis tujuan tidak ditemukan.',
          });
        }
        if (enc.status === 'FINALIZED' || enc.status === 'AMENDED') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'ENCOUNTER_FINALIZED',
            message:
              'Rekam medis sudah difinalisasi. Lampirkan berkas baru melalui amandemen medis (MEDICAL_AMENDMENT).',
          });
        }
      }

      if (dto.owner_resource_type === 'BRANCH') {
        const brRes = await client.query<RequestUploadUrlQueryRow2>(FIND_BRANCH_ACTIVE_SQL, [
          dto.owner_resource_id,
          organizationId,
        ]);
        if (!brRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tujuan tidak ditemukan.',
          });
        }
      }

      const idRes = await client.query<RequestUploadUrlQueryRow2>(GENERATE_UUID_SQL);
      const fileAssetId = idRes.rows[0]?.id;
      if (!fileAssetId) {
        throw new Error('Gagal membuat UUID berkas.');
      }

      const ext = MIME_TO_EXTENSION[mime] ?? 'bin';
      const objectKey = this.storage.buildTenantObjectKey(
        organizationId,
        dto.owner_resource_type,
        fileAssetId,
        ext,
      );
      const branchId =
        dto.owner_resource_type === 'BRANCH'
          ? dto.owner_resource_id
          : (auth.activeBranchId ?? null);

      await client.query(INSERT_FILE_ASSET_SQL, [
        fileAssetId,
        organizationId,
        branchId,
        this.storage.provider,
        this.storage.bucket,
        objectKey,
        dto.original_file_name.trim(),
        mime,
        dto.size_bytes,
        dto.owner_resource_type,
        dto.owner_resource_id,
        dto.is_shared_with_customer ?? false,
        auth.userId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'FILE_UPLOAD_REQUESTED',
        resourceType: 'FileAsset',
        resourceId: fileAssetId,
        correlationId,
        metadata: {
          owner_resource_type: dto.owner_resource_type,
          declared_mime_type: mime,
          size_bytes: dto.size_bytes,
        },
      });

      const uploadUrl = await this.storage.createPresignedPutUrl({
        objectKey,
        contentType: mime,
        contentLength: dto.size_bytes,
        expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
      });

      return {
        file_asset_id: fileAssetId,
        upload_url: uploadUrl,
        expires_at: new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString(),
        required_headers: { 'Content-Type': mime },
      };
    });
  }

  async confirmUpload(
    auth: AuthContext,
    fileId: string,
    correlationId?: string,
  ): Promise<FileAssetView> {
    const organizationId = auth.organizationId as string;

    const existing = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<FileAssetRow & { object_key: string }>(
        FIND_FILE_FOR_CONFIRM_SQL,
        [fileId, organizationId],
      );
      return res.rows[0] ?? null;
    });

    if (!existing) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Berkas tidak ditemukan.',
      });
    }

    if (
      auth.branchScopeMode === 'EXPLICIT' &&
      existing.branch_id &&
      !auth.allowedBranchIds.includes(existing.branch_id)
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki akses cabang terhadap berkas ini.',
      });
    }

    if (existing.upload_status === 'READY') {
      return mapFileAssetRow(existing);
    }

    const head = await this.storage.headObject(existing.object_key);
    if (!head || head.contentLength <= 0 || head.contentLength > MAX_FILE_SIZE_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Objek berkas belum terunggah ke penyimpanan atau ukurannya tidak valid.',
      });
    }

    const headBytes = await this.storage.readObjectHeadBytes(existing.object_key, 64);
    const detectedMime = headBytes ? detectMimeFromMagicBytes(headBytes) : null;
    const declaredMime = existing.declared_mime_type.trim().toLowerCase();
    const isSafeMime =
      detectedMime !== null && ALLOWED_MIME_SET.has(detectedMime) && detectedMime === declaredMime;

    if (!isSafeMime) {
      await this.prisma.withTenantTransaction(organizationId, async (client) => {
        await client.query(REJECT_FILE_ASSET_SQL, [fileId, organizationId]);
        await this.audit.recordInTx(client, {
          organizationId,
          branchId: existing.branch_id,
          actorUserId: auth.userId,
          action: 'FILE_UPLOAD_REJECTED',
          resourceType: 'FileAsset',
          resourceId: fileId,
          outcome: 'DENIED',
          correlationId,
          reason: 'MAGIC_BYTE_MISMATCH',
        });
      });

      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Isi berkas tidak cocok dengan format aman yang diizinkan (PNG/JPEG/WEBP/PDF).',
      });
    }

    const fullBytes =
      typeof this.storage.readFullObjectBytes === 'function'
        ? await this.storage.readFullObjectBytes(existing.object_key)
        : headBytes;
    let finalByteLength = head.contentLength;
    let exifStripped = false;
    let scanEngine: 'CLAMAV' | 'FALLBACK_SIGNATURE' = 'FALLBACK_SIGNATURE';

    if (fullBytes) {
      const scanRes = await this.clamav.scanBuffer(fullBytes);
      scanEngine = scanRes.engine;
      if (!scanRes.clean) {
        if (
          scanRes.signature === 'CLAMAV_UNAVAILABLE' ||
          scanRes.signature === 'CLAMAV_UNEXPECTED_RESPONSE'
        ) {
          throw new DomainException({
            status: HttpStatus.SERVICE_UNAVAILABLE,
            code: 'INTERNAL_ERROR',
            message:
              'Layanan pemindaian antivirus sementara tidak tersedia. Berkas tetap dikarantina dan akan dipindai ulang otomatis.',
          });
        }
        await this.prisma.withTenantTransaction(organizationId, async (client) => {
          await client.query(REJECT_FILE_ASSET_SQL, [fileId, organizationId]);
          await this.audit.recordInTx(client, {
            organizationId,
            branchId: existing.branch_id,
            actorUserId: auth.userId,
            action: 'FILE_UPLOAD_REJECTED',
            resourceType: 'FileAsset',
            resourceId: fileId,
            outcome: 'DENIED',
            correlationId,
            reason: `MALWARE_DETECTED:${scanRes.signature ?? 'UNKNOWN'}`,
          });
        });
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
          message:
            'Berkas ditolak karena terdeteksi potensi ancaman keamanan oleh pemindai antivirus.',
        });
      }

      if (
        (detectedMime === 'image/jpeg' || detectedMime === 'image/png') &&
        typeof this.storage.putObjectBuffer === 'function'
      ) {
        const sanitized = stripImageMetadata(fullBytes, detectedMime);
        if (sanitized.stripped) {
          await this.storage.putObjectBuffer({
            objectKey: existing.object_key,
            body: sanitized.buffer,
            contentType: detectedMime,
          });
          finalByteLength = sanitized.buffer.length;
          exifStripped = true;
        }
      }
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const updated = await client.query<FileAssetRow>(CONFIRM_FILE_ASSET_SQL, [
        fileId,
        organizationId,
        detectedMime,
        finalByteLength,
      ]);

      await this.outbox.publishInTx(client, {
        organizationId,
        branchId: existing.branch_id,
        aggregateType: 'FileAsset',
        aggregateId: fileId,
        eventType: 'file.uploaded',
        correlationId,
        payload: {
          file_asset_id: fileId,
          owner_resource_type: existing.owner_resource_type,
          owner_resource_id: existing.owner_resource_id,
          verified_mime_type: detectedMime,
          exif_stripped: exifStripped,
          antivirus_engine: scanEngine,
        },
      });

      await this.audit.recordInTx(client, {
        organizationId,
        branchId: existing.branch_id,
        actorUserId: auth.userId,
        action: 'FILE_UPLOAD_CONFIRMED',
        resourceType: 'FileAsset',
        resourceId: fileId,
        correlationId,
        metadata: {
          verified_mime_type: detectedMime,
          size_bytes: finalByteLength,
          exif_stripped: exifStripped,
          antivirus_engine: scanEngine,
        },
      });

      const row = updated.rows[0];
      if (!row) {
        throw new Error('Gagal memperbarui status FileAsset.');
      }
      return mapFileAssetRow(row);
    });
  }

  async getDownloadUrl(
    auth: AuthContext,
    fileId: string,
    meta: { correlationId?: string; ip?: string },
  ): Promise<DownloadUrlResponse> {
    const organizationId = auth.organizationId as string;

    const row = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<GetDownloadUrlQueryRow>(FIND_FILE_FOR_DOWNLOAD_SQL, [
        fileId,
        organizationId,
      ]);
      const file = res.rows[0];
      if (!file) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Berkas tidak ditemukan.',
        });
      }
      if (
        auth.branchScopeMode === 'EXPLICIT' &&
        file.branch_id &&
        !auth.allowedBranchIds.includes(file.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Anda tidak memiliki akses cabang terhadap berkas ini.',
        });
      }
      if (
        CLINICAL_OWNER_RESOURCE_TYPES.has(file.owner_resource_type) &&
        !auth.effectivePermissions.includes('clinical.encounter.read')
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Izin rekam medis (clinical.encounter.read) diperlukan untuk mengunduh berkas klinis.',
        });
      }
      if (file.upload_status !== 'READY') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
          message: 'Berkas belum siap diunduh.',
        });
      }

      if (CLINICAL_OWNER_RESOURCE_TYPES.has(file.owner_resource_type)) {
        await client.query(INSERT_FILE_MEDICAL_ACCESS_SQL, [
          organizationId,
          file.branch_id ?? auth.activeBranchId ?? null,
          auth.userId,
          file.owner_resource_id,
          file.id,
          meta.correlationId ?? null,
          meta.ip ?? null,
        ]);
      }

      return file;
    });

    const resolvedMime = row.verified_mime_type ?? row.declared_mime_type;
    const downloadUrl = await this.storage.createPresignedGetUrl({
      objectKey: row.object_key,
      expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
      downloadFileName: row.original_file_name,
      contentType: resolvedMime,
      disposition: resolvedMime === 'application/pdf' ? 'attachment' : 'inline',
    });

    return {
      file_asset_id: row.id,
      download_url: downloadUrl,
      expires_at: new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000).toISOString(),
      mime_type: resolvedMime,
      original_file_name: row.original_file_name,
    };
  }

  async softDelete(auth: AuthContext, fileId: string, correlationId?: string) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<SoftDeleteQueryRow>(FIND_FILE_FOR_DELETE_SQL, [
        fileId,
        organizationId,
      ]);
      const file = res.rows[0];
      if (!file) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Berkas tidak ditemukan.',
        });
      }
      if (
        auth.branchScopeMode === 'EXPLICIT' &&
        file.branch_id &&
        !auth.allowedBranchIds.includes(file.branch_id)
      ) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Anda tidak memiliki akses cabang untuk menghapus berkas ini.',
        });
      }
      if (file.is_locked_by_finalized_record) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'FINALIZED_FILE_LOCKED',
          message:
            'Berkas terkunci oleh rekam medis yang telah difinalisasi dan tidak dapat dihapus.',
        });
      }

      await client.query(SOFT_DELETE_FILE_ASSET_SQL, [fileId, organizationId]);
      await this.audit.recordInTx(client, {
        organizationId,
        branchId: file.branch_id,
        actorUserId: auth.userId,
        action: 'FILE_DELETED',
        resourceType: 'FileAsset',
        resourceId: fileId,
        correlationId,
      });

      return { id: fileId, deleted: true };
    });
  }

  async assertReadyFileOwnedByOrg(
    client: PoolClient,
    organizationId: string,
    fileAssetId: string,
  ): Promise<{ id: string; mime_type: string }> {
    const res = await client.query<AssertReadyFileOwnedByOrgQueryRow>(FIND_READY_FILE_OWNED_SQL, [
      fileAssetId,
      organizationId,
    ]);
    const file = res.rows[0];
    if (!file) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Berkas tidak ditemukan pada organisasi aktif.',
      });
    }
    if (file.upload_status !== 'READY') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Berkas belum selesai dikonfirmasi (status READY) sehingga belum dapat ditautkan.',
      });
    }
    return {
      id: file.id,
      mime_type: file.verified_mime_type ?? file.declared_mime_type,
    };
  }
}
