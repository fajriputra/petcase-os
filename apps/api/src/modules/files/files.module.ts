import { Module } from '@nestjs/common';
import { ClamavScannerService } from './clamav-scanner.service';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';

@Module({
  controllers: [FilesController],
  providers: [FilesService, ClamavScannerService],
  exports: [FilesService, ClamavScannerService],
})
export class FilesModule {}
