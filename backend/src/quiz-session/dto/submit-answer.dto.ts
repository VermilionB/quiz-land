import { IsOptional, IsString, IsArray, IsInt } from 'class-validator';

export class SubmitAnswerDto {
  @IsString()
  sessionId: string;

  @IsString()
  questionId: string;

  @IsArray()
  @IsString({ each: true })
  submittedOptionIds: string[];

  @IsInt()
  timeSpentSeconds: number;

  @IsString()
  @IsOptional()
  submittedAnswerText?: string;
}
