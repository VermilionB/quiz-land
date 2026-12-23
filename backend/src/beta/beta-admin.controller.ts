import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { assertAdminTelegramId } from '../common/admin';
import { ReqUser, type TUser } from '../user/user.decorator';
import { BetaService } from './beta.service';
import { BetaAdminResetDto, BetaAdminSettingsDto } from './dto/create-beta.dto';

@Controller('beta/admin')
export class BetaAdminController {
  constructor(private readonly betaService: BetaService) {}

  @Get('stats')
  stats(@ReqUser() user: TUser) {
    assertAdminTelegramId(user.telegramId);
    return this.betaService.adminStats();
  }

  @Patch('settings')
  updateSettings(@ReqUser() user: TUser, @Body() dto: BetaAdminSettingsDto) {
    assertAdminTelegramId(user.telegramId);
    return this.betaService.adminUpdateSettings(user, dto);
  }

  @Post('reset')
  reset(@ReqUser() user: TUser, @Body() dto: BetaAdminResetDto) {
    assertAdminTelegramId(user.telegramId);
    return this.betaService.adminReset(user, dto);
  }

  @Get('export')
  export(@ReqUser() user: TUser) {
    assertAdminTelegramId(user.telegramId);
    return this.betaService.adminExport();
  }

  @Post('cleanup')
  cleanup(@ReqUser() user: TUser) {
    assertAdminTelegramId(user.telegramId);
    return this.betaService.adminCleanup(user);
  }
}
