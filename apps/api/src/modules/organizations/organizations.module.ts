import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { RbacModule } from '../rbac/rbac.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  imports: [FilesModule, RbacModule, SubscriptionsModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
