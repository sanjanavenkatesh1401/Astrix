import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  // The Roles & Permissions module belongs only to the administrator role.
  private assertOrganizationAdmin(user: any) {
    const adminRoles = ['Admin / Asset Manager', 'Organization Admin'];
    if (
      !Array.isArray(user?.roles) ||
      !user.roles.some((role: string) => adminRoles.includes(role))
    ) {
      throw new ForbiddenException(
        'Only the Admin / Asset Manager can manage roles and permissions',
      );
    }
  }

  @Get('permissions')
  @RequirePermissions('roles.read')
  listPermissions(@Req() req: any) {
    this.assertOrganizationAdmin(req.user);
    return this.rolesService.listPermissions();
  }

  @Get('people')
  @RequirePermissions('roles.read')
  listPeople(@Req() req: any) {
    this.assertOrganizationAdmin(req.user);
    return this.rolesService.listPeople(req.user.tenantId);
  }

  @Get()
  @RequirePermissions('roles.read')
  findAll(@Req() req: any) {
    this.assertOrganizationAdmin(req.user);
    return this.rolesService.findAll(req.user.tenantId);
  }

  @Post()
  @RequirePermissions('roles.create')
  create(@Body() body: any, @Req() req: any) {
    this.assertOrganizationAdmin(req.user);
    return this.rolesService.create(
      req.user.tenantId,
      body.roleName,
      body.description,
      body.permissionIds,
      req.user.id,
    );
  }

  @Put(':id')
  @RequirePermissions('roles.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    this.assertOrganizationAdmin(req.user);
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid role ID');
    }
    return this.rolesService.update(req.user.tenantId, id, body, req.user.id);
  }
}
