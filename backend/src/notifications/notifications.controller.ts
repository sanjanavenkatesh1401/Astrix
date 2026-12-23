import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('notifications')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @RequirePermissions('notifications.read')
  findAll(@Req() req: any) {
    return this.notificationsService.findAll(req.user.tenantId, req.user.id);
  }

  @Patch(':id/read')
  @RequirePermissions('notifications.read')
  markRead(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid notification ID');
    return this.notificationsService.markRead(req.user.tenantId, req.user.id, id);
  }

  @Post('read-all')
  @RequirePermissions('notifications.read')
  markAllRead(@Req() req: any) {
    return this.notificationsService.markAllRead(req.user.tenantId, req.user.id);
  }
}
