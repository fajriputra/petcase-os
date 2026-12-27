import {
  IsArray,
  IsEmail,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { AccountTypeOption } from './auth.types';

export class RegisterDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsIn(['business', 'pet_parent'])
  account_type?: AccountTypeOption;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  plan_code?: string;

  @IsOptional()
  @IsIn(['MONTHLY', 'YEARLY'])
  billing_interval?: 'MONTHLY' | 'YEARLY';

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class GoogleOAuthCallbackDto {
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  id_token?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  full_name?: string;

  @IsOptional()
  @IsIn(['business', 'pet_parent'])
  account_type?: AccountTypeOption;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  code_verifier?: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class PasskeyRegisterVerifyDto {
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(1024)
  credential_id?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(4096)
  public_key?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  device_name!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  transports?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(512)
  challenge?: string;

  @IsOptional()
  @IsObject()
  attestation_response?: Record<string, unknown>;
}

export class PasskeyLoginOptionsDto {
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;
}

export class PasskeyLoginVerifyDto {
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(1024)
  credential_id?: string;

  @IsOptional()
  @IsObject()
  assertion_response?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  challenge?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  authenticator_data?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  client_data_json?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  signature?: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class VerifyEmailDto {
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class ResendVerificationPublicDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  plan_code?: string;

  @IsOptional()
  @IsIn(['MONTHLY', 'YEARLY'])
  billing_interval?: 'MONTHLY' | 'YEARLY';
}

export class LoginDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class MfaVerifyDto {
  @IsString()
  @MinLength(10)
  mfa_challenge_token!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(32)
  code!: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class MfaConfirmDto {
  @IsString()
  @Length(6, 6)
  code!: string;
}

export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  @MinLength(16)
  refresh_token?: string;

  @IsOptional()
  @IsIn(['COOKIE', 'BEARER'])
  transport?: 'COOKIE' | 'BEARER';
}

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(16)
  token!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  new_password!: string;
}

export class RegisterDeviceTokenDto {
  @IsIn(['ANDROID', 'IOS', 'WEB'])
  platform!: 'ANDROID' | 'IOS' | 'WEB';

  @IsIn(['FCM', 'APNS', 'EXPO', 'WEB_PUSH'])
  provider!: 'FCM' | 'APNS' | 'EXPO' | 'WEB_PUSH';

  @IsString()
  @MinLength(16)
  @MaxLength(512)
  push_token!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  device_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  app_version?: string;
}
