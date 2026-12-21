import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import type { StockReservationSource } from './stock-reservations.types';

const SOURCES: readonly StockReservationSource[] = [
  'ECOMMERCE_ORDER',
  'SURGERY',
  'DISPENSING',
  'MANUAL',
];

export class CreateStockReservationDto {
  @IsUUID()
  warehouse_id!: string;

  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsIn(SOURCES)
  source_type?: StockReservationSource;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  source_id!: string;

  @Matches(/^\d+(\.\d{1,4})?$/)
  quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
