import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '@petcare/shared';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService<ApiEnv, true>) {}

  get<K extends keyof ApiEnv>(key: K): ApiEnv[K] {
    return this.configService.get(key, { infer: true });
  }

  get corsOrigins(): string[] {
    return this.get('CORS_ORIGINS')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
  }
}
