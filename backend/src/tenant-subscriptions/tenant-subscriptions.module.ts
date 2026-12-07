import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { TenantSubscriptionsController } from './tenant-subscriptions.controller';
import { TenantSubscriptionsService } from './tenant-subscriptions.service';

@Module({
  imports: [DatabaseModule],
  controllers: [TenantSubscriptionsController],
  providers: [TenantSubscriptionsService],
})
export class TenantSubscriptionsModule {}