import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class RoleAssignmentInputDto {
  @IsUUID('4')
  role_id!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID('4')
  branch_id?: string | null;
}

export class InviteMemberDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsIn(['EXPLICIT', 'ALL_BRANCHES'])
  branch_scope_mode?: 'EXPLICIT' | 'ALL_BRANCHES';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  branch_ids?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RoleAssignmentInputDto)
  role_assignments?: RoleAssignmentInputDto[];
}

export class UpdateMembershipDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'SUSPENDED', 'REVOKED'])
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
}

export class UpdateMembershipBranchesDto {
  @IsIn(['EXPLICIT', 'ALL_BRANCHES'])
  branch_scope_mode!: 'EXPLICIT' | 'ALL_BRANCHES';

  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  branch_ids!: string[];
}

export class UpdateMembershipRolesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RoleAssignmentInputDto)
  assignments!: RoleAssignmentInputDto[];
}

export class CreateRoleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_]+$/, {
    message: 'Kode peran hanya boleh berisi huruf kapital, angka, dan garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsArray()
  @ArrayMinSize(1, { message: 'Pilih minimal satu hak akses untuk peran ini.' })
  @ArrayMaxSize(150)
  @IsString({ each: true })
  permission_codes!: string[];
}

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Pilih minimal satu hak akses untuk peran ini.' })
  @ArrayMaxSize(150)
  @IsString({ each: true })
  permission_codes?: string[];
}
