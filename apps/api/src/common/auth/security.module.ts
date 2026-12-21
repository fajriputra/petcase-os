import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { IdempotencyService } from '../idempotency/idempotency.service';
import { AccessControlGuard } from './access-control.guard';
import { AuthCacheService } from './auth-cache.service';

@Global()
@Module({
  providers: [
    AuthCacheService,
    IdempotencyService,
    AccessControlGuard,
    {
      provide: APP_GUARD,
      useExisting: AccessControlGuard,
    },
  ],
  exports: [AuthCacheService, IdempotencyService, AccessControlGuard],
})
export class SecurityModule {}
