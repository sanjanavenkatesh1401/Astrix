import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Param,
  BadRequestException,
} from '@nestjs/common';

import { SubscriptionPlansService } from './subscription-plans.service';

@Controller('subscription-plans')
export class SubscriptionPlansController {
  constructor(
    private readonly plansService: SubscriptionPlansService,
  ) {}

  @Get()
  findAll() {
    return this.plansService.findAll();
  }

  @Post()
  create(@Body() body: any) {
    return this.plansService.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(id)) {
      throw new BadRequestException(
        'Invalid subscription plan ID',
      );
    }

    return this.plansService.update(id, body);
  }
}