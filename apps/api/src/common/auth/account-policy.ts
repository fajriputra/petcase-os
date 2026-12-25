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
 * Hanya pemilik yang boleh membuat bisnis:
 * - akun yang mendaftar sendiri (belum pernah memiliki keanggotaan mana pun), atau
 * - akun yang memegang peran ORG_OWNER di minimal satu bisnis.
 * Staf yang ditambahkan lewat undangan (dokter, resepsionis, dsb.) tidak diizinkan,
 * termasuk bila keanggotaannya kemudian dinonaktifkan.
 */
export async function userCanCreateOrganization(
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

  if (memberships.length === 0) {
    return true;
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
      return true;
    }
  }
  return false;
}

/**
 * Mengembalikan true jika akun pengguna sudah pernah memiliki keanggotaan bisnis sebelumnya
 * (dipakai untuk membatasi uji coba gratis 14 hari hanya 1x per akun pemilik bisnis baru).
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
