import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RequestPhoneLinkOtpDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(32)
  phone!: string;
}

export class LinkPhoneDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(32)
  phone!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Kode OTP telepon harus terdiri dari 6 digit angka.' })
  otp_code?: string;
}

export class CreatePortalReviewDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  comment?: string;

  @IsIn(['ONLINE_ORDER', 'ONLINE_BOOKING', 'CLINIC_VISIT', 'POS_SALE', 'STOREFRONT'])
  verified_source_type!:
    'ONLINE_ORDER' | 'ONLINE_BOOKING' | 'CLINIC_VISIT' | 'POS_SALE' | 'STOREFRONT';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  source_reference?: string;
}
