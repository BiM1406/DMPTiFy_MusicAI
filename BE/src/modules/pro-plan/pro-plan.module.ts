import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProPlanController } from './pro-plan.controller.js';
import { ProPlanService } from './pro-plan.service.js';

@Module({
  imports: [BillingModule, NotificationsModule],
  controllers: [ProPlanController],
  providers: [ProPlanService],
  exports: [ProPlanService],
})
export class ProPlanModule {}
