import { Controller, Get, Header, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { ReportsService } from './reports.service';
import type { ReportExportDataset } from './reports.types';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @RouteScope('ORG_WIDE')
  @RequirePermission('reports.read')
  getOverview(
    @CurrentAuth() auth: AuthContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branch_id', new ParseUUIDPipe({ optional: true })) branchId?: string,
  ) {
    return this.reports.getOverview(auth, { from, to, branch_id: branchId });
  }

  @Get('inventory-valuation')
  @RouteScope('ORG_WIDE')
  @RequirePermission('reports.read')
  getInventoryValuation(
    @CurrentAuth() auth: AuthContext,
    @Query('branch_id', new ParseUUIDPipe({ optional: true })) branchId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.reports.getInventoryValuation(auth, branchId, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Get('export')
  @RouteScope('ORG_WIDE')
  @RequirePermission('reports.export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(
    @CurrentAuth() auth: AuthContext,
    @Query('dataset') dataset: ReportExportDataset = 'revenue',
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('branch_id', new ParseUUIDPipe({ optional: true })) branchId: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.reports.exportCsv(auth, dataset, { from, to, branch_id: branchId });
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.content);
  }

  @Get('export-xlsx')
  @RouteScope('ORG_WIDE')
  @RequirePermission('reports.export')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  async exportXlsx(
    @CurrentAuth() auth: AuthContext,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('branch_id', new ParseUUIDPipe({ optional: true })) branchId: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.reports.exportXlsx(auth, { from, to, branch_id: branchId });
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  }
}
