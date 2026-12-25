import { Controller, type MessageEvent, Query, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RealtimeService } from './realtime.service';

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  @Sse('branch-stream')
  @RouteScope('AUTH_ONLY')
  streamBranch(
    @CurrentAuth() auth: AuthContext,
    @Query('organization_id') organizationId: string,
    @Query('branch_id') branchId: string,
  ): Promise<Observable<MessageEvent>> {
    return this.realtime.streamForBranch(auth, organizationId ?? '', branchId ?? '');
  }

  @Sse('portal-stream')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  streamPortal(@CurrentAuth() auth: AuthContext): Observable<MessageEvent> {
    return this.realtime.streamForPortal(auth);
  }
}
