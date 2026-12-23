import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { PaymentsController } from './payments.controller';
import { PaymentsAdminController } from './payments-admin.controller';
import { TelegramWebhookController } from './telegram-webhook.controller';
import { PaymentsService } from './payments.service';

@Module({
  controllers: [
    PaymentsController,
    PaymentsAdminController,
    TelegramWebhookController,
  ],
  providers: [PaymentsService, PrismaService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
