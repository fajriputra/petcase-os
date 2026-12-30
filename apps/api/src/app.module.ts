import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { SecurityModule } from './common/auth/security.module';
import { IdempotencyModule } from './common/idempotency/idempotency.module';
import { StructuredLoggerModule } from './common/logging/logger.module';
import { MailModule } from './common/mail/mail.module';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { OutboxModule } from './common/outbox/outbox.module';
import { DocumentSequenceModule } from './common/sequences/document-sequence.module';
import { AppConfigModule } from './config/app-config.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { CatalogsModule } from './modules/catalogs/catalogs.module';
import { ChatModule } from './modules/chat/chat.module';
import { ClinicalModule } from './modules/clinical/clinical.module';
import { CommunityModule } from './modules/community/community.module';
import { CustomersModule } from './modules/customers/customers.module';
import { EcommerceModule } from './modules/ecommerce/ecommerce.module';
import { FilesModule } from './modules/files/files.module';
import { FinanceModule } from './modules/finance/finance.module';
import { GovernanceModule } from './modules/governance/governance.module';
import { HardwareModule } from './modules/hardware/hardware.module';
import { HospitalAdvancedModule } from './modules/hospital-advanced/hospital-advanced.module';
import { HospitalModule } from './modules/hospital/hospital.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { IntelligenceModule } from './modules/intelligence/intelligence.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { LaboratoryModule } from './modules/laboratory/laboratory.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { PatientsModule } from './modules/patients/patients.module';
import { PetServicesModule } from './modules/pet-services/pet-services.module';
import { PharmacyModule } from './modules/pharmacy/pharmacy.module';
import { PlatformModule } from './modules/platform/platform.module';
import { PortalModule } from './modules/portal/portal.module';
import { PrivacyAccountModule } from './modules/privacy/privacy.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SurgeryModule } from './modules/surgery/surgery.module';
import { QueueModule } from './queue/queue.module';
import { WorkersModule } from './queue/workers/workers.module';
import { StorageModule } from './storage/storage.module';

/**
 * Root module Modular Monolith Pawsnora.
 */
@Module({
  imports: [
    AppConfigModule,
    StructuredLoggerModule,
    DatabaseModule,
    IdempotencyModule,
    DocumentSequenceModule,
    MailModule,
    QueueModule,
    WorkersModule,
    OutboxModule,
    StorageModule,
    AuditModule,
    SecurityModule,
    HealthModule,
    AuthModule,
    RealtimeModule,
    FilesModule,
    NotificationsModule,
    CalendarModule,
    OrganizationsModule,
    CatalogsModule,
    RbacModule,
    SubscriptionsModule,
    PlatformModule,
    CustomersModule,
    PatientsModule,
    SchedulingModule,
    ClinicalModule,
    InventoryModule,
    ProcurementModule,
    PharmacyModule,
    FinanceModule,
    PetServicesModule,
    HospitalModule,
    HospitalAdvancedModule,
    SurgeryModule,
    GovernanceModule,
    IntegrationsModule,
    EcommerceModule,
    LaboratoryModule,
    ReportsModule,
    PrivacyAccountModule,
    PortalModule,
    ChatModule,
    AccountingModule,
    IntelligenceModule,
    CommunityModule,
    HardwareModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*path}');
  }
}
