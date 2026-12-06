
import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly databaseService: DatabaseService,
  ) {}

  async findAll() {
    const result = await this.databaseService.getPool().query(`
      SELECT
        id,
        tenant_code,
        organization_name,
        industry,
        country,
        timezone,
        currency,
        status,
        plan_id
      FROM public.tenants
      ORDER BY organization_name ASC
    `);

    return result.rows;
  }
}
