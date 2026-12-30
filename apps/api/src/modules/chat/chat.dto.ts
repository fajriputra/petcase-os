import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import type { ChatSenderRole, ChatThreadStatus, ChatThreadType } from './chat.types';

const CHAT_THREAD_TYPES: readonly ChatThreadType[] = ['GENERAL', 'TELE_TRIAGE', 'BOOKING', 'ORDER'];

const CHAT_THREAD_STATUSES: readonly ChatThreadStatus[] = ['OPEN', 'RESOLVED', 'ARCHIVED'];

const STAFF_SENDER_ROLES: readonly ChatSenderRole[] = ['STAFF', 'VETERINARIAN'];

export class CreatePortalChatThreadDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsOptional()
  @IsIn(CHAT_THREAD_TYPES)
  thread_type?: ChatThreadType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  subject!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  initial_message!: string;

  @IsOptional()
  @IsUUID()
  pet_id?: string;
}

export class SendPortalChatMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Matches(/^\/api\/v1\/chat\/media\/[A-Za-z0-9._-]+$/, {
    message: 'URL lampiran chat tidak valid.',
  })
  attachment_url?: string;
}

export class SendStaffChatMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Matches(/^\/api\/v1\/chat\/media\/[A-Za-z0-9._-]+$/, {
    message: 'URL lampiran chat tidak valid.',
  })
  attachment_url?: string;

  @IsOptional()
  @IsIn(STAFF_SENDER_ROLES)
  sender_role?: 'STAFF' | 'VETERINARIAN';
}

export class UpdateChatThreadStatusDto {
  @IsIn(CHAT_THREAD_STATUSES)
  status!: ChatThreadStatus;
}

export class UploadChatPhotoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(7_500_000)
  data_url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  filename?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  mime_type?: string;
}
