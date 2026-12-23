import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import {
  QuizAccessMode,
  QuizDifficulty,
  QuizPublicationStatus,
  QuizReportMode,
} from '@prisma/client';

export const QUIZ_CATALOG_CATEGORIES = [
  'educational',
  'psychology',
  'personality',
  'intelligence',
  'logic',
  'erudition',
  'geography',
  'memory',
  'emotional_intelligence',
  'entertainment',
] as const;

export class AdminUpdateQuizCatalogDto {
  @IsOptional()
  @IsEnum(QuizAccessMode)
  accessMode?: QuizAccessMode;

  @IsOptional()
  @IsEnum(QuizReportMode)
  reportMode?: QuizReportMode;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  priceXtr?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(QUIZ_CATALOG_CATEGORIES, { each: true })
  categories?: string[];

  @IsOptional()
  @IsEnum(QuizDifficulty)
  difficulty?: QuizDifficulty | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  estimatedMinutes?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(['ru', 'en', 'vi'], { each: true })
  languages?: string[];

  @IsOptional()
  @IsEnum(QuizPublicationStatus)
  publicationStatus?: QuizPublicationStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  version?: number;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}
