
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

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
    return this.usersService.findAll(tenantId);
  }

  @Post()
  create(@Body() body: any) {
    this.validateTenantId(body.tenantId);
    return this.usersService.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: any) {
    this.validateTenantId(body.tenantId);
    return this.usersService.update(id, body);
  }
}
