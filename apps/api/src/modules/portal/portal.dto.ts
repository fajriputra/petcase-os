import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class LinkPhoneDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(32)
  phone!: string;
}
