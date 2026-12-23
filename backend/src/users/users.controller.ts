import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('users.read')
  findAll(@Req() req: any) {
    return this.usersService.findAll(req.user.tenantId);
  }

  @Get(':id')
  @RequirePermissions('users.read')
  findOne(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid user ID');
    }
    return this.usersService.findOne(req.user.tenantId, id);
  }

  @Post()
  @RequirePermissions('users.create')
  create(@Body() body: any, @Req() req: any) {
    return this.usersService.create(
      { ...body, tenantId: req.user.tenantId },
      req.user.id,
    );
  }

  @Put(':id')
  @RequirePermissions('users.update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid user ID');
    }
    return this.usersService.update(
      id,
      { ...body, tenantId: req.user.tenantId },
      req.user.id,
    );
  }

  @Post(':id/reset-password')
  @RequirePermissions('users.update')
  resetPassword(
    @Param('id') id: string,
    @Body() body: { password?: string },
    @Req() req: any,
  ) {
    if (!isUuid(id)) {
      throw new BadRequestException('Invalid user ID');
    }
    return this.usersService.resetPassword(
      req.user.tenantId,
      id,
      body?.password,
      req.user.id,
    );
  }
}
