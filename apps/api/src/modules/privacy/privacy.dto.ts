import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class RequestEmailOtpDto {
  @IsEmail()
  email!: string;
}

export class VerifyEmailOtpDto {
  @IsEmail()
  email!: string;

  @Matches(/^\d{6}$/, { message: 'Kode OTP harus terdiri dari 6 digit angka.' })
  code!: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class RequestAccountDeletionDto {
  @IsOptional()
  @IsString()
  @MaxLength(600)
  reason?: string;
}
