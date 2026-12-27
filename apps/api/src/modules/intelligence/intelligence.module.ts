import { Module } from '@nestjs/common';
import { GeminiAssistClient } from './gemini-assist.client';
import { IntelligenceController } from './intelligence.controller';
import { IntelligenceService } from './intelligence.service';

@Module({
  controllers: [IntelligenceController],
  providers: [GeminiAssistClient, IntelligenceService],
  exports: [IntelligenceService],
})
export class IntelligenceModule {}
