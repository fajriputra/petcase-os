import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { RealtimeService } from './realtime.service';

export interface RequestWithVerifiedBranchStream extends Request {
  auth?: AuthContext;
  verifiedBranchStream?: {
    organizationId: string;
    branchId: string;
  };
}

/**
 * Guard untuk endpoint `@Sse('realtime/branch-stream')`.
 * Memverifikasi UUID & hak akses cabang SEBELUM NestJS mengunci header `200 text/event-stream`,
 * sehingga error 400/403 selalu dikembalikan dengan kode status HTTP kanonis.
 */
@Injectable()
export class BranchStreamGuard implements CanActivate {
  constructor(private readonly realtime: RealtimeService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithVerifiedBranchStream>();
    const auth = req.auth;
    if (!auth) return false;
    const rawOrg = req.query?.['organization_id'];
    const rawBranch = req.query?.['branch_id'];
    const organizationId = Array.isArray(rawOrg) ? String(rawOrg[0] ?? '') : String(rawOrg ?? '');
    const branchId = Array.isArray(rawBranch) ? String(rawBranch[0] ?? '') : String(rawBranch ?? '');

    const verified = await this.realtime.verifyBranchStreamAccess(auth, organizationId, branchId);
    req.verifiedBranchStream = verified;
    return true;
  }
}
