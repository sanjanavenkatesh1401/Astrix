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
import { WarrantiesService } from './warranties.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('warranties')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WarrantiesController {
  constructor(private readonly warrantiesService: WarrantiesService) {}

  @Get()
  @RequirePermissions('warranties.read')
  findAll(@Req() req: any, @Query() query: any) {
    return this.warrantiesService.findAll(req.user.tenantId, query);
  }

  @Post()
  @RequirePermissions('warranties.create')
  create(@Body() body: any, @Req() req: any) {
    return this.warrantiesService.create(req.user.tenantId, body, req.user.id);
  }

  @Put(':id')
  @RequirePermissions('warranties.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid warranty ID');
    return this.warrantiesService.update(req.user.tenantId, id, body, req.user.id);
  }
}
