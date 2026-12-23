import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Param,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';

import { SubscriptionPlansService } from './subscription-plans.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('subscription-plans')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SubscriptionPlansController {
  constructor(
    private readonly subscriptionPlansService: SubscriptionPlansService,
  ) {}

  @Get()
  @RequirePermissions('subscriptions.read')
  findAll() {
    return this.subscriptionPlansService.findAll();
  }

  @Post()
  @RequirePermissions('subscriptions.update')
  create(@Body() body: any) {
    return this.subscriptionPlansService.create(body);
  }

  @Put(':id')
  @RequirePermissions('subscriptions.update')
  update(@Param('id') id: string, @Body() body: any) {
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid subscription plan ID');
    }

    return this.subscriptionPlansService.update(id, body);
  }
}
