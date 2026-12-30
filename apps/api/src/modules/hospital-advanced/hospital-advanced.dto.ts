import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { ImagingModality, LabDeviceProtocol } from './hospital-advanced.types';

const IMAGING_MODALITIES: readonly ImagingModality[] = ['XRAY', 'USG', 'CT', 'MRI', 'ENDOSCOPY'];
const LAB_PROTOCOLS: readonly LabDeviceProtocol[] = ['HL7', 'ASTM'];

export class CreateBloodUnitDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  unit_code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  species_code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  blood_type!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  component_type!: string;

  @IsInt()
  @Min(10)
  @Max(2000)
  volume_ml!: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  donor_pet_name?: string;

  @IsISO8601({ strict: true })
  expires_at!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class UpdateBloodUnitDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  unit_code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  species_code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  blood_type?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  component_type?: string;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(2000)
  volume_ml?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  donor_pet_name?: string | null;

  @IsOptional()
  @IsISO8601({ strict: true })
  expires_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string | null;
}

export class RecordTransfusionDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  admission_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  crossmatch_result!: string;

  @IsInt()
  @Min(5)
  @Max(2000)
  volume_administered_ml!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reaction_notes?: string;
}

export class CreateIcuVentilatorLogDto {
  @IsUUID()
  admission_id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  ventilation_mode!: string;

  @IsOptional()
  @IsNumber()
  @Min(21)
  @Max(100)
  fio2_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(30)
  peep_cmh2o?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(2000)
  tidal_volume_ml?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  respiratory_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  spo2_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(120)
  etco2_mmhg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  map_mmhg?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateIcuVentilatorLogDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  ventilation_mode?: string;

  @IsOptional()
  @IsNumber()
  @Min(21)
  @Max(100)
  fio2_percent?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(30)
  peep_cmh2o?: number | null;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(2000)
  tidal_volume_ml?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  respiratory_rate?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  spo2_percent?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(120)
  etco2_mmhg?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  map_mmhg?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

export class CreateMedicalEquipmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  asset_code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  category!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serial_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  manufacturer?: string;

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(1825)
  calibration_interval_days?: number;
}

export class UpdateMedicalEquipmentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  asset_code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serial_number?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  manufacturer?: string | null;

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(1825)
  calibration_interval_days?: number;
}

export class RecordCalibrationDto {
  @IsISO8601()
  calibrated_at!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  technician_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  certificate_number?: string;

  @IsIn(['PASS', 'FAIL', 'CONDITIONAL'])
  result_status!: 'PASS' | 'FAIL' | 'CONDITIONAL';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateImagingStudyDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsIn(IMAGING_MODALITIES)
  modality!: ImagingModality;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  study_instance_uid?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  body_part!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\//i, { message: 'URL PACS viewer harus diawali http:// atau https://' })
  pacs_viewer_url?: string;
}

export class UpdateImagingStudyDto {
  @IsOptional()
  @IsIn(IMAGING_MODALITIES)
  modality?: ImagingModality;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  body_part?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  study_instance_uid?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\//i, { message: 'URL PACS viewer harus diawali http:// atau https://' })
  pacs_viewer_url?: string | null;
}

export class ReportImagingStudyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  findings!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  impression!: string;
}

export class IngestLabDeviceMessageDto {
  @IsOptional()
  @IsUUID()
  lab_order_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  device_name!: string;

  @IsIn(LAB_PROTOCOLS)
  protocol!: LabDeviceProtocol;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  raw_payload!: string;
}
