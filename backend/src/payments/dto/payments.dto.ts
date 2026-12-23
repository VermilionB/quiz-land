import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateOrderDto {
  @IsIn(['quiz_access', 'quiz_report', 'beta_report'])
  product: 'quiz_access' | 'quiz_report' | 'beta_report';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  targetId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  quizId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  reportId?: string;
}

export class RefundOrderDto {
  @IsString()
  @MaxLength(64)
  orderId: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
