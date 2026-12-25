import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { IdempotencyService } from '../idempotency/idempotency.service';
import { PublicRateLimitGuard } from '../rate-limit/public-rate-limit.guard';
import { AccessControlGuard } from './access-control.guard';
import { AuthCacheService } from './auth-cache.service';

@Global()
@Module({
  providers: [
    AuthCacheService,
    IdempotencyService,
    AccessControlGuard,
    PublicRateLimitGuard,
    {
      provide: APP_GUARD,
      useExisting: AccessControlGuard,
    },
    {
      provide: APP_GUARD,
      useExisting: PublicRateLimitGuard,
    },
  ],
  exports: [AuthCacheService, IdempotencyService, AccessControlGuard, PublicRateLimitGuard],
})
export class SecurityModule {}
