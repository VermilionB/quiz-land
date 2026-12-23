import {
  Body,
  Controller,
  Delete,
  Get,
  Put,
  Query,
} from '@nestjs/common';
import { ReqUser, type TUser } from '../user/user.decorator';
import { LeaderboardService } from './leaderboard.service';
import { UpdateLeaderboardProfileDto } from './dto/leaderboard.dto';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  @Get()
  getLeaderboard(
    @ReqUser() user: TUser,
    @Query('scope') scope?: string,
    @Query('period') period?: string,
    @Query('quizId') quizId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.leaderboardService.getLeaderboard(user, {
      scope,
      period,
      quizId,
      limit,
    });
  }

  @Get('quizzes')
  getRankableQuizzes() {
    return this.leaderboardService.getRankableQuizzes();
  }

  @Get('profile')
  getProfile(@ReqUser() user: TUser) {
    return this.leaderboardService.getProfile(user);
  }

  @Put('profile')
  updateProfile(
    @ReqUser() user: TUser,
    @Body() dto: UpdateLeaderboardProfileDto,
  ) {
    return this.leaderboardService.updateProfile(user, dto);
  }

  @Delete('profile')
  deleteProfile(@ReqUser() user: TUser) {
    return this.leaderboardService.updateProfile(user, { optedIn: false });
  }
}
