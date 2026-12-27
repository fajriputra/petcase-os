import { Global, Module } from '@nestjs/common';
import { BranchStreamGuard } from './branch-stream.guard';
import { RealtimeController } from './realtime.controller';
import { RealtimeService } from './realtime.service';

@Global()
@Module({
  controllers: [RealtimeController],
  providers: [RealtimeService, BranchStreamGuard],
  exports: [RealtimeService],
})
export class RealtimeModule {}
