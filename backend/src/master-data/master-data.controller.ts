import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MasterDataService } from './master-data.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('master-data')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MasterDataController {
  constructor(private readonly service: MasterDataService) {}

  // Departments
  @Get('departments')
  @RequirePermissions('master_data.read')
  listDepartments(@Req() req: any) {
    return this.service.listDepartments(req.user.tenantId);
  }

  @Post('departments')
  @RequirePermissions('master_data.create')
  createDepartment(@Body() body: any, @Req() req: any) {
    return this.service.createDepartment(req.user.tenantId, body, req.user.id);
  }

  @Put('departments/:id')
  @RequirePermissions('master_data.update')
  updateDepartment(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid department ID');
    return this.service.updateDepartment(req.user.tenantId, id, body, req.user.id);
  }

  @Delete('departments/:id')
  @RequirePermissions('master_data.delete')
  deleteDepartment(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid department ID');
    return this.service.deleteDepartment(req.user.tenantId, id, req.user.id);
  }

  // Locations
  @Get('locations')
  @RequirePermissions('master_data.read')
  listLocations(@Req() req: any) {
    return this.service.listLocations(req.user.tenantId);
  }

  @Post('locations')
  @RequirePermissions('master_data.create')
  createLocation(@Body() body: any, @Req() req: any) {
    return this.service.createLocation(req.user.tenantId, body, req.user.id);
  }

  @Put('locations/:id')
  @RequirePermissions('master_data.update')
  updateLocation(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid location ID');
    return this.service.updateLocation(req.user.tenantId, id, body, req.user.id);
  }

  @Delete('locations/:id')
  @RequirePermissions('master_data.delete')
  deleteLocation(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid location ID');
    return this.service.deleteLocation(req.user.tenantId, id, req.user.id);
  }

  // Asset categories
  @Get('categories')
  @RequirePermissions('master_data.read')
  listCategories(@Req() req: any) {
    return this.service.listCategories(req.user.tenantId);
  }

  @Post('categories')
  @RequirePermissions('master_data.create')
  createCategory(@Body() body: any, @Req() req: any) {
    return this.service.createCategory(req.user.tenantId, body, req.user.id);
  }

  @Put('categories/:id')
  @RequirePermissions('master_data.update')
  updateCategory(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid category ID');
    return this.service.updateCategory(req.user.tenantId, id, body, req.user.id);
  }

  @Delete('categories/:id')
  @RequirePermissions('master_data.delete')
  deleteCategory(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid category ID');
    return this.service.deleteCategory(req.user.tenantId, id, req.user.id);
  }
}
