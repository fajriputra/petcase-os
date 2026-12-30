import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { HARDWARE_CONNECTION_MODES, HARDWARE_DEVICE_CATEGORIES } from './hardware.constants';

export class CreateBranchDeviceDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  code?: string;

  @IsString()
  @MinLength(2, { message: 'Nama perangkat minimal 2 karakter.' })
  @MaxLength(120)
  name!: string;

  @IsIn([...HARDWARE_DEVICE_CATEGORIES])
  category!: (typeof HARDWARE_DEVICE_CATEGORIES)[number];

  @IsIn([...HARDWARE_CONNECTION_MODES])
  connection_mode!: (typeof HARDWARE_CONNECTION_MODES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  station_label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  vendor_model?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  is_default_for_category?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateBranchDeviceDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn([...HARDWARE_CONNECTION_MODES])
  connection_mode?: (typeof HARDWARE_CONNECTION_MODES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  station_label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  vendor_model?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  is_default_for_category?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateBridgeTokenDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  label?: string;
}

export class BridgeHeartbeatDeviceItemDto {
  @IsString()
  @MaxLength(32)
  device_code!: string;

  @IsIn(['ONLINE', 'OFFLINE', 'ERROR'])
  status!: 'ONLINE' | 'OFFLINE' | 'ERROR';

  @IsOptional()
  @IsString()
  @MaxLength(240)
  detail?: string;
}

export class BridgeHeartbeatDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  bridge_version?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  bridge_host?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BridgeHeartbeatDeviceItemDto)
  devices?: BridgeHeartbeatDeviceItemDto[];
}

export class BridgeEventLogDto {
  @IsString()
  @MaxLength(32)
  device_code!: string;

  @IsIn(['HEARTBEAT', 'TEST_PING', 'TEST_PRINT', 'PRINT_JOB', 'WEIGHT_READING', 'HL7_INGEST', 'DICOM_INGEST', 'ERROR'])
  event_type!:
    | 'HEARTBEAT'
    | 'TEST_PING'
    | 'TEST_PRINT'
    | 'PRINT_JOB'
    | 'WEIGHT_READING'
    | 'HL7_INGEST'
    | 'DICOM_INGEST'
    | 'ERROR';

  @IsIn(['SUCCESS', 'FAILED', 'QUEUED'])
  status!: 'SUCCESS' | 'FAILED' | 'QUEUED';

  @IsOptional()
  @IsString()
  @MaxLength(400)
  payload_summary?: string;
}
