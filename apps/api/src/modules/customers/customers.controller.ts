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
  Query,
} from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  CreateCustomerDto,
  ListCustomersQueryDto,
  PseudonymizeCustomerDto,
  UpdateCustomerDto,
} from './customers.dto';
import { CustomersService } from './customers.service';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.read')
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListCustomersQueryDto) {
    return this.customers.list(auth, query);
  }

  @Post()
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.manage')
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateCustomerDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.customers.create(auth, dto, meta.correlationId || undefined);
  }

  @Get(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.read')
  getById(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.customers.getById(auth, id, meta.correlationId || undefined);
  }

  @Patch(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.manage')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.customers.update(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.manage')
  softDelete(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.customers.softDelete(auth, id, meta.correlationId || undefined);
  }

  @Post(':id/pseudonymize')
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.privacy.pseudonymize')
  @HttpCode(HttpStatus.OK)
  pseudonymize(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PseudonymizeCustomerDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.customers.pseudonymize(auth, id, dto, meta.correlationId || undefined);
  }

  @Get(':id/pets')
  @RouteScope('ORG_WIDE')
  @RequirePermission('customer.read')
  listPets(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.customers.listPets(auth, id, meta.correlationId || undefined);
  }
}
