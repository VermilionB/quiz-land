import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateLeaderboardProfileDto {
  @IsBoolean()
  optedIn: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  nickname?: string;

  @IsOptional()
  @IsBoolean()
  showAvatar?: boolean;
}
