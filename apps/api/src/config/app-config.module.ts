import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { parseApiEnv } from '@petcare/shared';
import { AppConfigService } from './app-config.service';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      validate: (config) => parseApiEnv(config),
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
