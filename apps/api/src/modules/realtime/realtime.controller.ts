import { Controller, type MessageEvent, Query, Req, Sse, UseGuards } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import {
  BranchStreamGuard,
  type RequestWithVerifiedBranchStream,
} from './branch-stream.guard';
import { RealtimeService } from './realtime.service';

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  @Sse('branch-stream')
  @RouteScope('AUTH_ONLY')
  @UseGuards(BranchStreamGuard)
  streamBranch(
    @Req() req: RequestWithVerifiedBranchStream,
    @Query('organization_id') organizationId: string,
    @Query('branch_id') branchId: string,
  ): Observable<MessageEvent> {
    const verified = req.verifiedBranchStream;
    return this.realtime.createVerifiedBranchStream(
      verified?.organizationId ?? organizationId ?? '',
      verified?.branchId ?? branchId ?? '',
    );
  }

  @Sse('portal-stream')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  streamPortal(@CurrentAuth() auth: AuthContext): Observable<MessageEvent> {
    return this.realtime.streamForPortal(auth);
  }
}
