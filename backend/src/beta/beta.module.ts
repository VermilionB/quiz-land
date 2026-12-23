import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { BetaController } from './beta.controller';
import { BetaAdminController } from './beta-admin.controller';
import { BetaService } from './beta.service';

@Module({
  controllers: [BetaController, BetaAdminController],
  providers: [BetaService, PrismaService],
  exports: [BetaService],
})
export class BetaModule {}
