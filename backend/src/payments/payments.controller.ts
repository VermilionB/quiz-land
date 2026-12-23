import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ReqUser, type TUser } from '../user/user.decorator';
import { PaymentsService } from './payments.service';
import { CreateOrderDto } from './dto/payments.dto';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('status')
  getStatus(
    @ReqUser() user: TUser,
    @Query('quizId') quizId?: string,
    @Query('reportId') reportId?: string,
  ) {
    return this.paymentsService.getStatus(user, { quizId, reportId });
  }

  @Post('orders')
  createOrder(@ReqUser() user: TUser, @Body() dto: CreateOrderDto) {
    return this.paymentsService.createOrder(user, dto);
  }
}
