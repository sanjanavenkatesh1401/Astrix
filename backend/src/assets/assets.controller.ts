import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AssetsService } from './assets.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('assets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get()
  @RequirePermissions('assets.read')
  findAll(@Req() req: any, @Query() query: any) {
    return this.assetsService.findAll(req.user.tenantId, query);
  }

  @Get(':id')
  @RequirePermissions('assets.read')
  findOne(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid asset ID');
    return this.assetsService.findOne(req.user.tenantId, id);
  }

  @Post()
  @RequirePermissions('assets.create')
  create(@Body() body: any, @Req() req: any) {
    return this.assetsService.create(req.user.tenantId, body, req.user.id);
  }

  @Put(':id')
  @RequirePermissions('assets.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid asset ID');
    return this.assetsService.update(req.user.tenantId, id, body, req.user.id);
  }

  @Delete(':id')
  @RequirePermissions('assets.delete')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid asset ID');
    return this.assetsService.retire(req.user.tenantId, id, req.user.id);
  }
}
