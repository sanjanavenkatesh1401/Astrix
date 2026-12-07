import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Param,
  BadRequestException,
} from '@nestjs/common';

import { TenantSubscriptionsService } from './tenant-subscriptions.service';

@Controller('tenant-subscriptions')
export class TenantSubscriptionsController {
  constructor(
    private readonly subscriptionsService: TenantSubscriptionsService,
  ) {}

  // Get all tenant subscriptions
  @Get()
  findAll() {
    return this.subscriptionsService.findAll();
  }

  // Create a new tenant subscription
  @Post()
  create(@Body() body: any) {
    return this.subscriptionsService.create(body);
  }

  // Update an existing tenant subscription
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(id)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    return this.subscriptionsService.update(id, body);
  }
}