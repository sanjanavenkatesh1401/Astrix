import {
  BadRequestException,
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  findAll(@Query('tenantId') tenantId: string) {
    if (
      !tenantId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)
    ) {
      throw new BadRequestException('A valid tenantId is required');
    }

    return this.rolesService.findAll(tenantId);
  }
}