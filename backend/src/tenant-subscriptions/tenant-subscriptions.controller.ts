import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Param,
  BadRequestException,
  Req,
  UseGuards,
} from '@nestjs/common';

import { TenantSubscriptionsService } from './tenant-subscriptions.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('tenant-subscriptions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TenantSubscriptionsController {
  constructor(
    private readonly subscriptionsService: TenantSubscriptionsService,
  ) {}

  @Get()
  @RequirePermissions('subscriptions.read')
  findAll(@Req() req: any) {
    return this.subscriptionsService.findAll(req.user.tenantId);
  }

  @Post()
  @RequirePermissions('subscriptions.update')
  create(@Body() body: any, @Req() req: any) {
    return this.subscriptionsService.create(
      { ...body, tenantId: req.user.tenantId },
      req.user.id,
    );
  }

  @Put(':id')
  @RequirePermissions('subscriptions.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    return this.subscriptionsService.update(
      id,
      req.user.tenantId,
      body,
      req.user.id,
    );
  }
}
