import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AssignmentsService } from './assignments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { isUuid } from '../common/db-helpers';

@Controller('assignments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get()
  @RequirePermissions('assignments.read')
  findAll(@Req() req: any, @Query() query: any) {
    return this.assignmentsService.findAll(req.user, query);
  }

  @Get(':id/asset')
  @RequirePermissions('assignments.read')
  getAssignmentAsset(@Param('id') id: string, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid assignment ID');
    return this.assignmentsService.getAssignmentAsset(req.user, id);
  }

  @Post()
  @RequirePermissions('assignments.create')
  assign(@Body() body: any, @Req() req: any) {
    return this.assignmentsService.assign(req.user.tenantId, body, req.user.id);
  }

  @Post(':id/return')
  @RequirePermissions('assignments.return')
  returnAsset(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid assignment ID');
    return this.assignmentsService.returnAsset(
      req.user.tenantId,
      id,
      body ?? {},
      req.user.id,
    );
  }

  @Post(':id/transfer')
  @RequirePermissions('assignments.transfer')
  transfer(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!isUuid(id)) throw new BadRequestException('Invalid assignment ID');
    return this.assignmentsService.transfer(
      req.user.tenantId,
      id,
      body ?? {},
      req.user.id,
    );
  }
}
