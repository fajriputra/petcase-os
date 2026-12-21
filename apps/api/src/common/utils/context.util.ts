import { HttpStatus } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { DomainException } from '../exceptions/domain.exception';

export function requireOrgContext(auth: AuthContext): string {
  if (!auth.organizationId) {
    throw new DomainException({
      status: HttpStatus.BAD_REQUEST,
      code: 'VALIDATION_ERROR',
      message: 'Konteks organisasi wajib diisi.',
    });
  }
  return auth.organizationId;
}

export function requireOrgBranchContext(auth: AuthContext): { orgId: string; branchId: string } {
  if (!auth.organizationId || !auth.activeBranchId) {
    throw new DomainException({
      status: HttpStatus.BAD_REQUEST,
      code: 'VALIDATION_ERROR',
      message: 'Konteks organisasi dan cabang wajib diisi.',
    });
  }
  return { orgId: auth.organizationId, branchId: auth.activeBranchId };
}
