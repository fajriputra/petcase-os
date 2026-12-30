import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  CurrentAuth,
  PublicEndpoint,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { BillingPreviewQueryDto, QuickBillInvoiceDto } from './billing-integration.dto';
import { BillingIntegrationService } from './billing-integration.service';
import {
  AddCashMovementDto,
  CloseCashSessionDto,
  CompletePosSaleDto,
  CreateCreditNoteDto,
  CreateExpenseDto,
  CreateInvoiceDto,
  CreatePaymentDto,
  CreateRefundDto,
  CreateVoucherDto,
  FinanceVersionDto,
  OpenCashSessionDto,
  RedeemLoyaltyPointsDto,
  UpdateExpenseDto,
  UpdateVoucherDto,
  UpsertLoyaltyProgramDto,
  ValidateVoucherDto,
  VoidInvoiceDto,
} from './finance.dto';
import { FinanceService } from './finance.service';
import type { InboundPaymentWebhookPayload } from './finance.types';
import { LoyaltyService } from './loyalty.service';

@Controller()
export class FinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly loyalty: LoyaltyService,
    private readonly billingIntegration: BillingIntegrationService,
  ) {}

  @Get('cash-sessions')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos', { allowReadOnlyOnLapse: true })
  @RequirePermission('pos.session.manage')
  listCashSessions(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.finance.listCashSessions(auth, { page, page_size: pageSize });
  }

  @Post('cash-sessions/open')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos')
  @RequirePermission('pos.session.manage')
  @HttpCode(HttpStatus.CREATED)
  openCashSession(@CurrentAuth() auth: AuthContext, @Body() dto: OpenCashSessionDto) {
    return this.finance.openCashSession(auth, dto);
  }

  @Post('cash-sessions/:id/movements')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos')
  @RequirePermission('pos.session.manage')
  @HttpCode(HttpStatus.CREATED)
  addCashMovement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddCashMovementDto,
  ) {
    return this.finance.addCashMovement(auth, id, dto);
  }

  @Post('cash-sessions/:id/close')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos')
  @RequirePermission('pos.session.manage')
  @HttpCode(HttpStatus.OK)
  closeCashSession(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCashSessionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.closeCashSession(auth, id, dto, meta.correlationId || undefined);
  }

  @Get('sales/checkout-options')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos', { allowReadOnlyOnLapse: true })
  @RequirePermission('pos.sale.execute')
  getPosCheckoutOptions(@CurrentAuth() auth: AuthContext) {
    return this.finance.getPosCheckoutOptions(auth);
  }

  @Get('sales')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos', { allowReadOnlyOnLapse: true })
  @RequirePermission('pos.sale.execute')
  listSales(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.finance.listSales(auth, { q, page, page_size: pageSize });
  }

  @Get('sales/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos', { allowReadOnlyOnLapse: true })
  @RequirePermission('pos.sale.execute')
  getSale(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.getSale(auth, id);
  }

  @Post('sales/complete')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.pos')
  @RequirePermission('pos.sale.execute')
  @HttpCode(HttpStatus.CREATED)
  completePosSale(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CompletePosSaleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.completePosSale(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('finance/billing-preview')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission([
    'finance.invoice.manage',
    'finance.invoice.read',
    'grooming.manage',
    'hospital.admission.manage',
    'clinical.encounter.write',
    'clinical.encounter.draft',
    'clinical.encounter.finalize',
    'clinical.encounter.read',
    'surgery.manage',
    'laboratory.manage',
  ])
  getBillingPreview(@CurrentAuth() auth: AuthContext, @Query() query: BillingPreviewQueryDto) {
    return this.billingIntegration.getBillingPreview(auth, query);
  }

  @Post('invoices/quick-bill')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.invoice.manage')
  @HttpCode(HttpStatus.CREATED)
  quickBillInvoice(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: QuickBillInvoiceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.billingIntegration.quickBillInvoice(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('invoices')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission(['finance.invoice.read', 'pos.sale.execute'])
  listInvoices(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.finance.listInvoices(auth, { status, q, page, page_size: pageSize });
  }

  @Post('invoices')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.invoice.manage')
  @HttpCode(HttpStatus.CREATED)
  createInvoice(@CurrentAuth() auth: AuthContext, @Body() dto: CreateInvoiceDto) {
    return this.finance.createInvoice(auth, dto);
  }

  @Get('invoices/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission(['finance.invoice.read', 'finance.invoice.manage', 'pos.sale.execute'])
  getInvoice(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.getInvoiceById(auth, id);
  }

  @Post('invoices/:id/issue')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.invoice.manage')
  @HttpCode(HttpStatus.OK)
  issueInvoice(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FinanceVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.issueInvoice(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('invoices/:id/void')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.invoice.void')
  @HttpCode(HttpStatus.OK)
  voidInvoice(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidInvoiceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.voidInvoice(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('payments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.payment.record')
  @HttpCode(HttpStatus.CREATED)
  createPayment(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreatePaymentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.createPayment(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('webhooks/payments/:provider')
  @PublicEndpoint()
  @HttpCode(HttpStatus.OK)
  handlePaymentWebhook(
    @Param('provider') provider: string,
    @Body() body: InboundPaymentWebhookPayload,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.handlePaymentWebhookFromRequest(provider, body, meta);
  }

  @Post('webhooks/payments/:provider/:orgSlug')
  @PublicEndpoint()
  @HttpCode(HttpStatus.OK)
  handleTenantPaymentWebhook(
    @Param('provider') provider: string,
    @Param('orgSlug') orgSlug: string,
    @Body() body: InboundPaymentWebhookPayload,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.handlePaymentWebhookFromRequest(provider, body, meta, orgSlug);
  }

  @Post('credit-notes')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.credit_note.issue')
  @HttpCode(HttpStatus.CREATED)
  issueCreditNote(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateCreditNoteDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.issueCreditNote(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('payments/:id/refunds')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.refund.manage')
  @HttpCode(HttpStatus.CREATED)
  createRefund(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateRefundDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.createRefund(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('expenses/categories')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.payment.record')
  listExpenseCategories(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.finance.listExpenseCategories(auth, { q, page, page_size: pageSize });
  }

  @Get('expenses')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.payment.record')
  listExpenses(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.finance.listExpenses(auth, { q, category, page, page_size: pageSize });
  }

  @Post('expenses')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.payment.record')
  @HttpCode(HttpStatus.CREATED)
  createExpense(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateExpenseDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.createExpense(auth, dto, meta.correlationId || undefined);
  }

  @Patch('expenses/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.payment.record')
  updateExpense(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.updateExpense(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('expenses/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('finance.payment.record')
  deleteExpense(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.finance.deleteExpense(auth, id, meta.correlationId || undefined);
  }

  @Get('promos/vouchers')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty', { allowReadOnlyOnLapse: true })
  @RequirePermission('promo.voucher.manage')
  listVouchers(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.loyalty.listVouchers(auth, { q, page, page_size: pageSize });
  }

  @Post('promos/vouchers')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty')
  @RequirePermission('promo.voucher.manage')
  @HttpCode(HttpStatus.CREATED)
  createVoucher(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateVoucherDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.loyalty.createVoucher(auth, dto, meta.correlationId || undefined);
  }

  @Post('promos/vouchers/validate')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty')
  @RequirePermission(['promo.voucher.manage', 'pos.sale.execute'])
  @HttpCode(HttpStatus.OK)
  validateVoucher(@CurrentAuth() auth: AuthContext, @Body() dto: ValidateVoucherDto) {
    return this.loyalty.validateVoucher(auth, dto);
  }

  @Patch('promos/vouchers/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty')
  @RequirePermission('promo.voucher.manage')
  updateVoucher(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVoucherDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.loyalty.updateVoucher(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('promos/vouchers/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty')
  @RequirePermission('promo.voucher.manage')
  deleteVoucher(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.loyalty.deleteVoucher(auth, id, meta.correlationId || undefined);
  }

  @Get('loyalty/program')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty', { allowReadOnlyOnLapse: true })
  @RequirePermission('loyalty.manage')
  getLoyaltyProgram(@CurrentAuth() auth: AuthContext) {
    return this.loyalty.getProgram(auth);
  }

  @Put('loyalty/program')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty')
  @RequirePermission('loyalty.manage')
  upsertLoyaltyProgram(@CurrentAuth() auth: AuthContext, @Body() dto: UpsertLoyaltyProgramDto) {
    return this.loyalty.upsertProgram(auth, dto);
  }

  @Get('loyalty/member-card/:token')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty', { allowReadOnlyOnLapse: true })
  @RequirePermission('pos.sale.execute')
  lookupMemberCard(@CurrentAuth() auth: AuthContext, @Param('token') token: string) {
    return this.loyalty.lookupMemberCard(auth, token);
  }

  @Get('customers/:id/loyalty')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty', { allowReadOnlyOnLapse: true })
  @RequirePermission('loyalty.manage')
  getCustomerLoyalty(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.loyalty.getCustomerLoyalty(auth, id);
  }

  @Post('customers/:id/loyalty/redeem')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.loyalty')
  @RequirePermission('loyalty.manage')
  @HttpCode(HttpStatus.OK)
  redeemLoyalty(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RedeemLoyaltyPointsDto,
  ) {
    return this.loyalty.redeemPoints(auth, id, dto);
  }
}
