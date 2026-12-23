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

import { OrganizationsService } from './organizations.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('organizations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  findAll(@Req() req: any) {
    return this.organizationsService.findAll(req.user.tenantId);
  }

  @Post()
  @RequirePermissions('subscriptions.update')
  create(@Body() body: any) {
    return this.organizationsService.create(body);
  }

  @Put(':id')
  @RequirePermissions('subscriptions.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid organization ID');
    }

    if (id !== req.user.tenantId) {
      throw new BadRequestException('You can only update your own organization');
    }

    return this.organizationsService.update(id, body);
  }
}
