import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ReqUser, type TUser } from '../user/user.decorator';
import { BetaService } from './beta.service';
import {
  BetaEnrollDto,
  BetaEventDto,
  BetaFinishAttemptDto,
  BetaStartAttemptDto,
  BetaSubmitAnswerDto,
} from './dto/create-beta.dto';

@Controller('beta')
export class BetaController {
  constructor(private readonly betaService: BetaService) {}

  @Get('status')
  getStatus(
    @ReqUser() user: TUser,
    @Query('campaign') campaign?: string,
    @Query('lang') lang?: string,
    @Query('platform') platform?: string,
  ) {
    return this.betaService.getStatus(user, campaign, lang, platform);
  }

  @Delete('me')
  deleteMyData(@ReqUser() user: TUser) {
    return this.betaService.deleteMyData(user);
  }

  @Post('enroll')
  enroll(@ReqUser() user: TUser, @Body() dto: BetaEnrollDto) {
    return this.betaService.enroll(user, dto);
  }

  @Post('attempt/start')
  startAttempt(@ReqUser() user: TUser, @Body() dto: BetaStartAttemptDto) {
    return this.betaService.startAttempt(user, dto);
  }

  @Get('attempt')
  getAttempt(
    @ReqUser() user: TUser,
    @Query('attemptId') attemptId?: string,
    @Query('lang') lang?: string,
  ) {
    return this.betaService.getCurrentAttempt(user, attemptId, lang);
  }

  @Put('attempt/:id/answer')
  submitAnswer(
    @ReqUser() user: TUser,
    @Param('id') attemptId: string,
    @Body() dto: BetaSubmitAnswerDto,
  ) {
    return this.betaService.submitAnswer(user, attemptId, dto);
  }

  @Post('attempt/:id/finish')
  finishAttempt(
    @ReqUser() user: TUser,
    @Param('id') attemptId: string,
    @Body() dto: BetaFinishAttemptDto,
  ) {
    return this.betaService.finishAttempt(user, attemptId, dto);
  }

  @Get('reports')
  listReports(@ReqUser() user: TUser, @Query('lang') lang?: string) {
    return this.betaService.listReports(user, lang);
  }

  @Get('report/latest')
  getLatestReport(@ReqUser() user: TUser, @Query('lang') lang?: string) {
    return this.betaService.getLatestReport(user, lang);
  }

  @Get('report/:id')
  getReport(
    @ReqUser() user: TUser,
    @Param('id') reportId: string,
    @Query('lang') lang?: string,
  ) {
    return this.betaService.getReport(user, reportId, lang);
  }

  @Post('events')
  recordEvent(@ReqUser() user: TUser, @Body() dto: BetaEventDto) {
    return this.betaService.recordClientEvent(user, dto);
  }
}
