import type { PrismaService } from '../../database/prisma.service';
import type {
  IsEmailVerifiedQueryRow,
  UserCanCreateOrganizationQueryRow,
  UserCanCreateOrganizationQueryRow2,
} from './auth.types';
import {
  IS_EMAIL_VERIFIED_SELECT_USERS_SQL,
  USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIPS_SQL,
  USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIP_ROLES_SQL,
} from './account-policy.queries';

export type OrganizationCreationStatus = 'ALLOWED' | 'ALREADY_OWNS_ORG' | 'STAFF_ACCOUNT';

/**
 * Kebijakan akun lintas modul (tanpa perubahan skema).
 */

/** Email pengguna sudah diverifikasi? */
export async function isEmailVerified(prisma: PrismaService, userId: string): Promise<boolean> {
  const res = await prisma.queryGlobal<IsEmailVerifiedQueryRow>(
    IS_EMAIL_VERIFIED_SELECT_USERS_SQL,
    [userId],
  );
  return res.rows[0]?.email_verified_at != null;
}

/**
 * Mengecek kelayakan pembuatan bisnis dengan kebijakan 1 Akun Pemilik = 1 Bisnis:
 * - Hanya akun yang belum pernah memiliki keanggotaan bisnis mana pun yang berstatus `ALLOWED`.
 * - Pemilik yang sudah memiliki bisnis (`ALREADY_OWNS_ORG`) diarahkan menambah cabang atau mengganti paket.
 * - Staf undangan (`STAFF_ACCOUNT`) tidak diizinkan membuat bisnis sendiri.
 */
export async function getOrganizationCreationStatus(
  prisma: PrismaService,
  userId: string,
): Promise<OrganizationCreationStatus> {
  const memberships = await prisma.withSystemAuthTransaction(userId, async (client) => {
    const res = await client.query<UserCanCreateOrganizationQueryRow>(
      USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIPS_SQL,
      [userId],
    );
    return res.rows;
  });

  if (memberships.length === 0) {
    return 'ALLOWED';
  }

  for (const m of memberships) {
    const isOwner = await prisma.withTenantTransaction(m.organization_id, async (client) => {
      const res = await client.query<UserCanCreateOrganizationQueryRow2>(
        USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIP_ROLES_SQL,
        [m.organization_id, m.id],
      );
      return res.rows.length > 0;
    });
    if (isOwner) {
      return 'ALREADY_OWNS_ORG';
    }
  }
  return 'STAFF_ACCOUNT';
}

/**
 * Kebijakan 1 Akun Pemilik = 1 Bisnis:
 * hanya akun baru yang belum pernah memiliki keanggotaan bisnis mana pun yang boleh membuat bisnis.
 */
export async function userCanCreateOrganization(
  prisma: PrismaService,
  userId: string,
): Promise<boolean> {
  return !(await userHasPriorOrganization(prisma, userId));
}

/**
 * Mengembalikan true jika akun pengguna sudah pernah memiliki keanggotaan bisnis sebelumnya.
 */
export async function userHasPriorOrganization(
  prisma: PrismaService,
  userId: string,
): Promise<boolean> {
  const memberships = await prisma.withSystemAuthTransaction(userId, async (client) => {
    const res = await client.query<UserCanCreateOrganizationQueryRow>(
      USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIPS_SQL,
      [userId],
    );
    return res.rows;
  });
  return memberships.length > 0;
}
