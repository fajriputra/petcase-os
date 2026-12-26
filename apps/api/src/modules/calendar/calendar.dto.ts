import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class GoogleCalendarCallbackDto {
  @IsString()
  @IsNotEmpty({ message: 'Kode otorisasi Google wajib diisi.' })
  @MaxLength(2048)
  code!: string;

  @IsString()
  @IsNotEmpty({ message: 'Parameter state OAuth wajib diisi.' })
  @MaxLength(256)
  state!: string;
}

export class UpdateCalendarSettingsDto {
  @IsBoolean({ message: 'Status sinkronisasi wajib bernilai boolean.' })
  sync_enabled!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  @Matches(/^(primary|[a-zA-Z0-9._@+-]+)$/, {
    message: 'Format ID kalender Google tidak valid.',
  })
  google_calendar_id?: string;
}
