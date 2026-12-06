
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
} from '@nestjs/common';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  private validateTenantId(tenantId: string) {
    if (
      !tenantId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)
    ) {
      throw new BadRequestException('A valid tenantId is required');
    }
  }

  @Get()
  findAll(@Query('tenantId') tenantId: string) {
    this.validateTenantId(tenantId);
    return this.rolesService.findAll(tenantId);
  }

  @Post()
  create(@Body() body: any) {
    this.validateTenantId(body.tenantId);

    return this.rolesService.create(
      body.tenantId,
      body.roleName,
      body.description,
    );
  }
}
