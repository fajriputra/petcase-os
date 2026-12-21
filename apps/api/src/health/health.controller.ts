import { Controller, Get, Res } from '@nestjs/common';
import type { HealthLiveData, HealthReadyData } from '@petcare/types';
import type { Response } from 'express';
import { PublicEndpoint } from '../common/auth/auth.decorators';
import { HealthService } from './health.service';

@Controller('health')
@PublicEndpoint()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  getLive(): HealthLiveData {
    return this.healthService.getLive();
  }

  @Get('ready')
  getReady(@Res({ passthrough: true }) res: Response): Promise<HealthReadyData> {
    return this.healthService.getReadyForHttp(res);
  }
}
