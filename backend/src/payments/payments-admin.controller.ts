import { Body, Controller, Get, Post } from '@nestjs/common';
import { assertAdminTelegramId } from '../common/admin';
import { ReqUser, type TUser } from '../user/user.decorator';
import { PaymentsService } from './payments.service';
import { RefundOrderDto } from './dto/payments.dto';

@Controller('payments/admin')
export class PaymentsAdminController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('orders')
  listOrders(@ReqUser() user: TUser) {
    assertAdminTelegramId(user.telegramId);
    return this.paymentsService.adminListOrders(user);
  }

  @Post('refund')
  refund(@ReqUser() user: TUser, @Body() dto: RefundOrderDto) {
    assertAdminTelegramId(user.telegramId);
    return this.paymentsService.adminRefund(user, dto);
  }
}
