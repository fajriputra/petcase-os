import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  APPOINTMENT_STATUSES,
  DEPOSIT_STATUSES,
  QUEUE_SERVICE_TYPES,
  QUEUE_STATUSES,
} from './scheduling.constants';

export class ListAppointmentsQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsIn(APPOINTMENT_STATUSES)
  status?: string;

  @IsOptional()
  @IsUUID()
  resource_id?: string;

  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsOptional()
  @IsIn(DEPOSIT_STATUSES)
  deposit_status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class CreateAppointmentDto {
  @IsUUID()
  pet_id!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  service_ids!: string[];

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  resource_ids!: string[];

  @IsDateString()
  starts_at!: string;

  @IsDateString()
  ends_at!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsIn(DEPOSIT_STATUSES)
  deposit_status?: string;
}

export class VersionedActionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class CheckInAppointmentDto extends VersionedActionDto {
  @IsOptional()
  @IsBoolean()
  create_queue_ticket?: boolean;

  @IsOptional()
  @IsIn(QUEUE_SERVICE_TYPES)
  service_type?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  priority?: number;
}

export class RescheduleAppointmentDto extends VersionedActionDto {
  @IsDateString()
  starts_at!: string;

  @IsDateString()
  ends_at!: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  resource_ids?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CancelAppointmentDto extends VersionedActionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  cancel_reason!: string;
}

export class NoShowAppointmentDto extends VersionedActionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ListQueuesQueryDto {
  @IsOptional()
  @IsDateString()
  queue_date?: string;

  @IsOptional()
  @IsIn(QUEUE_SERVICE_TYPES)
  service_type?: string;

  @IsOptional()
  @IsIn(QUEUE_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class CreateQueueTicketDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  appointment_id?: string;

  @IsIn(QUEUE_SERVICE_TYPES)
  service_type!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  priority?: number;

  @IsOptional()
  @IsDateString()
  queue_date?: string;
}

export class UpdateQueueTicketDto {
  @IsOptional()
  @IsIn(QUEUE_SERVICE_TYPES)
  service_type?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  priority?: number;
}
