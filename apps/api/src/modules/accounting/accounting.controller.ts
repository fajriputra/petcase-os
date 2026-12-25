import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
  CreateEfakturDto,
  CreateGlAccountDto,
  CreateGlJournalDto,
  CreateGlPeriodDto,
} from './accounting.dto';
import { AccountingService } from './accounting.service';

@Controller('accounting')
@RouteScope('ORG_WIDE')
@RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
export class AccountingController {
  constructor(private readonly accounting: AccountingService) {}

  @Post('accounts/seed-defaults')
  @RequirePermission('accounting.manage')
  @HttpCode(HttpStatus.OK)
  seedDefaultAccounts(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.accounting.seedDefaultAccounts(auth, meta.correlationId || undefined);
  }

  @Get('accounts')
  @RequirePermission('accounting.read')
  listAccounts(@CurrentAuth() auth: AuthContext, @Query('account_type') accountType?: string) {
    return this.accounting.listAccounts(auth, accountType);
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

  @Get('periods')
  @RequirePermission('accounting.read')
  listPeriods(@CurrentAuth() auth: AuthContext) {
    return this.accounting.listPeriods(auth);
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

  @Get('journals')
  @RequirePermission('accounting.read')
  listJournals(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('source_type') sourceType?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.accounting.listJournals(auth, {
      status,
      from,
      to,
      source_type: sourceType,
      page,
      page_size: pageSize,
    });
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

  @Get('reports/trial-balance')
  @RequirePermission('accounting.read')
  getTrialBalance(
    @CurrentAuth() auth: AuthContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.getTrialBalance(auth, from, to);
  }

  @Get('reports/profit-loss')
  @RequirePermission('accounting.read')
  getProfitLoss(
    @CurrentAuth() auth: AuthContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.getProfitLoss(auth, from, to);
  }

  @Get('reports/balance-sheet')
  @RequirePermission('accounting.read')
  getBalanceSheet(@CurrentAuth() auth: AuthContext, @Query('as_of') asOf?: string) {
    return this.accounting.getBalanceSheet(auth, asOf);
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
}
