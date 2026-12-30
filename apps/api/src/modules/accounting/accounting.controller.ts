import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  CurrentAuth,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  BalanceSheetQueryDto,
  CreateEfakturDto,
  CreateGlAccountDto,
  CreateGlJournalDto,
  CreateGlPeriodDto,
  DateRangeReportQueryDto,
  EligibleEfakturInvoicesQueryDto,
  ExportReportCsvQueryDto,
  ListJournalsQueryDto,
  TrialBalanceQueryDto,
  UpdateEfakturDto,
  UpdateGlAccountDto,
  UpdateGlJournalDto,
} from './accounting.dto';
import { AccountingService } from './accounting.service';

@Controller('accounting')
@RouteScope('ORG_WIDE')
@RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
export class AccountingController {
  constructor(private readonly accounting: AccountingService) {}

  // ===========================================================================
  // CHART OF ACCOUNTS
  // ===========================================================================

  @Get('accounts/meta')
  @RequirePermission('accounting.read')
  getAccountsMeta(@CurrentAuth() auth: AuthContext) {
    return this.accounting.getAccountsMeta(auth);
  }

  @Post('accounts/seed-defaults')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  seedDefaultAccounts(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.accounting.seedDefaultAccounts(auth, meta.correlationId || undefined);
  }

  @Get('accounts')
  @RequirePermission('accounting.read')
  listAccounts(
    @CurrentAuth() auth: AuthContext,
    @Query('account_type') accountType?: string,
    @Query('is_active') isActive?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.accounting.listAccounts(auth, accountType, {
      q,
      is_active: isActive,
      page,
      page_size: pageSize,
    });
  }

  @Post('accounts')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.CREATED)
  createAccount(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateGlAccountDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.createAccount(auth, dto, meta.correlationId || undefined);
  }

  @Patch('accounts/:id')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  updateAccount(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGlAccountDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.updateAccount(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('accounts/:id')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  deleteAccount(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.deleteAccount(auth, id, meta.correlationId || undefined);
  }

  // ===========================================================================
  // ACCOUNTING PERIODS
  // ===========================================================================

  @Get('periods')
  @RequirePermission('accounting.read')
  listPeriods(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.accounting.listPeriods(auth, { q, page, page_size: pageSize });
  }

  @Post('periods')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.CREATED)
  createPeriod(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateGlPeriodDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.createPeriod(auth, dto, meta.correlationId || undefined);
  }

  @Post('periods/:id/close')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  closePeriod(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.closePeriod(auth, id, meta.correlationId || undefined);
  }

  // ===========================================================================
  // GENERAL LEDGER JOURNALS
  // ===========================================================================

  @Get('journals')
  @RequirePermission('accounting.read')
  listJournals(@CurrentAuth() auth: AuthContext, @Query() query: ListJournalsQueryDto) {
    return this.accounting.listJournals(auth, query);
  }

  @Post('journals')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.CREATED)
  createJournal(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateGlJournalDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.createJournal(auth, dto, meta.correlationId || undefined);
  }

  @Post('journals/auto-post-invoices')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  autoPostInvoices(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.accounting.autoPostInvoices(auth, meta.correlationId || undefined);
  }

  @Patch('journals/:id')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  updateJournal(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGlJournalDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.updateJournal(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('journals/:id')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  deleteJournal(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.deleteJournal(auth, id, meta.correlationId || undefined);
  }

  @Post('journals/:id/post')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  postJournal(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.postJournal(auth, id, meta.correlationId || undefined);
  }

  @Post('journals/:id/reverse')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  reverseJournal(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.reverseJournal(auth, id, meta.correlationId || undefined);
  }

  // ===========================================================================
  // FINANCIAL REPORTS
  // ===========================================================================

  @Get('reports/trial-balance')
  @RequirePermission('accounting.read')
  getTrialBalance(@CurrentAuth() auth: AuthContext, @Query() query: TrialBalanceQueryDto) {
    return this.accounting.getTrialBalance(auth, query);
  }

  @Get('reports/profit-loss')
  @RequirePermission('accounting.read')
  getProfitLoss(@CurrentAuth() auth: AuthContext, @Query() query: DateRangeReportQueryDto) {
    return this.accounting.getProfitLoss(auth, query.from, query.to);
  }

  @Get('reports/balance-sheet')
  @RequirePermission('accounting.read')
  getBalanceSheet(@CurrentAuth() auth: AuthContext, @Query() query: BalanceSheetQueryDto) {
    return this.accounting.getBalanceSheet(auth, query.as_of);
  }

  @Get('reports/export.csv')
  @RequirePermission('accounting.read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportReportCsv(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ExportReportCsvQueryDto,
    @Res() res: Response,
  ) {
    const file = await this.accounting.exportReportCsv(auth, query);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.content);
  }

  // ===========================================================================
  // TAX e-FAKTUR DJP
  // ===========================================================================

  @Get('efaktur/eligible-invoices')
  @RequirePermission('accounting.read')
  listEligibleEfakturInvoices(
    @CurrentAuth() auth: AuthContext,
    @Query() query: EligibleEfakturInvoicesQueryDto,
  ) {
    return this.accounting.listEligibleEfakturInvoices(auth, query);
  }

  @Get('efaktur/export.csv')
  @RequirePermission('accounting.read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportEfakturCsv(
    @CurrentAuth() auth: AuthContext,
    @Query('tax_period') taxPeriod: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.accounting.exportEfakturCsv(auth, taxPeriod);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.content);
  }

  @Post('efaktur/mark-exported')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  markEfakturExported(
    @CurrentAuth() auth: AuthContext,
    @Query('tax_period') taxPeriod: string | undefined,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.markEfakturExported(auth, taxPeriod, meta.correlationId || undefined);
  }

  @Get('efaktur')
  @RequirePermission('accounting.read')
  listEfaktur(
    @CurrentAuth() auth: AuthContext,
    @Query('tax_period') taxPeriod?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.accounting.listEfaktur(auth, taxPeriod, { page, page_size: pageSize });
  }

  @Post('efaktur')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.CREATED)
  createEfaktur(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateEfakturDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.createEfaktur(auth, dto, meta.correlationId || undefined);
  }

  @Patch('efaktur/:id')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  updateEfaktur(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEfakturDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.updateEfaktur(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('efaktur/:id')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  deleteEfaktur(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.accounting.deleteEfaktur(auth, id, meta.correlationId || undefined);
  }
}
