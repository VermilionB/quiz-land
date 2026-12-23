import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class BetaEnrollDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  campaignCode?: string;

  @IsBoolean()
  consentAccepted: boolean;

  @IsBoolean()
  ageConfirmed: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  locale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;
}

export class BetaStartAttemptDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  campaignCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  lang?: string;

  @IsOptional()
  @IsBoolean()
  retake?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;
}

export class BetaSubmitAnswerDto {
  @IsString()
  @MaxLength(64)
  questionId: string;

  @IsString()
  @MaxLength(16)
  optionId: string;
}

export class BetaFinishAttemptDto {
  @IsOptional()
  @IsString()
  @MaxLength(8)
  lang?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;
}

export class BetaEventDto {
  @IsString()
  @IsIn([
    'visit',
    'report_opened',
    'downloaded',
    'share_clicked',
    'voluntary_feedback',
    'client_error',
  ])
  eventName:
    | 'visit'
    | 'report_opened'
    | 'downloaded'
    | 'share_clicked'
    | 'voluntary_feedback'
    | 'client_error';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  reportId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  locale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

export class BetaAdminResetDto {
  @IsString()
  @MaxLength(64)
  telegramId: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class BetaAdminSettingsDto {
  @IsOptional()
  @IsBoolean()
  enrollmentEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  cap?: number;
}
