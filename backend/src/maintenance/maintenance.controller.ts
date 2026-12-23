import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MaintenanceService } from './maintenance.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('maintenance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get()
  @RequirePermissions('maintenance.read')
  findAll(@Req() req: any, @Query() query: any) {
    return this.maintenanceService.findAll(req.user, query);
  }

  @Post()
  @RequirePermissions('maintenance.create')
  create(@Body() body: any, @Req() req: any) {
    return this.maintenanceService.create(req.user, body);
  }

  @Put(':id')
  @RequirePermissions('maintenance.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid maintenance ID');
    return this.maintenanceService.update(req.user.tenantId, id, body, req.user.id);
  }
}
