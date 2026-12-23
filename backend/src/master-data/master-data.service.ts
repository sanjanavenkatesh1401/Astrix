import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { dbErrorMessage, writeAudit } from '../common/db-helpers';

@Injectable()
export class MasterDataService {
  constructor(private readonly databaseService: DatabaseService) {}

  // ---------- Departments ----------
  async listDepartments(tenantId: string) {
    const result = await this.databaseService.getPool().query(
      `
      SELECT d.id, d.department_code, d.name, d.head_user_id,
             u.name AS head_user_name, d.status, d.created_at,
             (SELECT COUNT(*)::int FROM public.users usr
              WHERE usr.department_id = d.id AND usr.tenant_id = d.tenant_id) AS user_count
      FROM public.departments d
      LEFT JOIN public.users u ON u.id = d.head_user_id
      WHERE d.tenant_id = $1
      ORDER BY d.name ASC
      `,
      [tenantId],
    );
    return result.rows;
  }

  async createDepartment(tenantId: string, input: any, actorId?: string) {
    if (!input.departmentCode?.trim() || !input.name?.trim()) {
      throw new BadRequestException('Department code and name are required');
    }
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      let result;
      try {
        result = await client.query(
          `INSERT INTO public.departments (tenant_id, department_code, name, head_user_id, status)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [
            tenantId,
            input.departmentCode.trim(),
            input.name.trim(),
            input.headUserId ?? null,
            input.status ?? 'active',
          ],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'create_department',
        recordId: result.rows[0].id,
        newValues: result.rows[0],
      });
      return { message: 'Department created successfully', department: result.rows[0] };
    });
  }

  async updateDepartment(tenantId: string, id: string, input: any, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.departments WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) throw new NotFoundException('Department not found');

      if (input.departmentCode !== undefined && !input.departmentCode?.trim()) {
        throw new BadRequestException('Department code cannot be empty');
      }
      if (input.name !== undefined && !input.name?.trim()) {
        throw new BadRequestException('Department name cannot be empty');
      }

      let result;
      try {
        result = await client.query(
          `UPDATE public.departments
           SET department_code = $1, name = $2, head_user_id = $3, status = $4
           WHERE id = $5 AND tenant_id = $6 RETURNING *`,
          [
            input.departmentCode?.trim() ?? existing.rows[0].department_code,
            input.name?.trim() ?? existing.rows[0].name,
            input.headUserId !== undefined ? input.headUserId : existing.rows[0].head_user_id,
            input.status ?? existing.rows[0].status,
            id,
            tenantId,
          ],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'update_department',
        recordId: id,
        oldValues: existing.rows[0],
        newValues: result.rows[0],
      });
      return { message: 'Department updated successfully', department: result.rows[0] };
    });
  }

  async deleteDepartment(tenantId: string, id: string, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.departments WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) throw new NotFoundException('Department not found');
      try {
        await client.query(`DELETE FROM public.departments WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException('Department is in use and cannot be deleted');
        throw error;
      }
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'delete_department',
        recordId: id,
        oldValues: existing.rows[0],
      });
      return { message: 'Department deleted successfully' };
    });
  }

  // ---------- Locations ----------
  async listLocations(tenantId: string) {
    const result = await this.databaseService.getPool().query(
      `
      SELECT l.id, l.location_code, l.name, l.address, l.country, l.timezone,
             l.status, l.created_at,
             (SELECT COUNT(*)::int FROM public.users usr
              WHERE usr.location_id = l.id AND usr.tenant_id = l.tenant_id) AS user_count
      FROM public.locations l
      WHERE l.tenant_id = $1
      ORDER BY l.name ASC
      `,
      [tenantId],
    );
    return result.rows;
  }

  async createLocation(tenantId: string, input: any, actorId?: string) {
    if (!input.locationCode?.trim() || !input.name?.trim()) {
      throw new BadRequestException('Location code and name are required');
    }
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      let result;
      try {
        result = await client.query(
          `INSERT INTO public.locations
             (tenant_id, location_code, name, address, country, timezone, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [
            tenantId,
            input.locationCode.trim(),
            input.name.trim(),
            input.address ?? null,
            input.country ?? null,
            input.timezone ?? null,
            input.status ?? 'active',
          ],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'create_location',
        recordId: result.rows[0].id,
        newValues: result.rows[0],
      });
      return { message: 'Location created successfully', location: result.rows[0] };
    });
  }

  async updateLocation(tenantId: string, id: string, input: any, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.locations WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) throw new NotFoundException('Location not found');

      if (input.locationCode !== undefined && !input.locationCode?.trim()) {
        throw new BadRequestException('Location code cannot be empty');
      }
      if (input.name !== undefined && !input.name?.trim()) {
        throw new BadRequestException('Location name cannot be empty');
      }

      let result;
      try {
        result = await client.query(
          `UPDATE public.locations
           SET location_code = $1, name = $2, address = $3, country = $4,
               timezone = $5, status = $6
           WHERE id = $7 AND tenant_id = $8 RETURNING *`,
          [
            input.locationCode?.trim() ?? existing.rows[0].location_code,
            input.name?.trim() ?? existing.rows[0].name,
            input.address !== undefined ? input.address : existing.rows[0].address,
            input.country !== undefined ? input.country : existing.rows[0].country,
            input.timezone !== undefined ? input.timezone : existing.rows[0].timezone,
            input.status ?? existing.rows[0].status,
            id,
            tenantId,
          ],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'update_location',
        recordId: id,
        oldValues: existing.rows[0],
        newValues: result.rows[0],
      });
      return { message: 'Location updated successfully', location: result.rows[0] };
    });
  }

  async deleteLocation(tenantId: string, id: string, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.locations WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) throw new NotFoundException('Location not found');
      try {
        await client.query(`DELETE FROM public.locations WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException('Location is in use and cannot be deleted');
        throw error;
      }
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'delete_location',
        recordId: id,
        oldValues: existing.rows[0],
      });
      return { message: 'Location deleted successfully' };
    });
  }

  // ---------- Asset categories ----------
  async listCategories(tenantId: string) {
    const result = await this.databaseService.getPool().query(
      `
      SELECT c.id, c.category_name, c.parent_id, p.category_name AS parent_name,
             c.description, c.status, c.created_at,
             (SELECT COUNT(*)::int FROM public.assets a
              WHERE a.category_id = c.id AND a.tenant_id = c.tenant_id) AS asset_count
      FROM public.asset_categories c
      LEFT JOIN public.asset_categories p ON p.id = c.parent_id
      WHERE c.tenant_id = $1
      ORDER BY c.category_name ASC
      `,
      [tenantId],
    );
    return result.rows;
  }

  async createCategory(tenantId: string, input: any, actorId?: string) {
    if (!input.categoryName?.trim()) {
      throw new BadRequestException('Category name is required');
    }
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      if (input.parentId) {
        const parent = await client.query(
          `SELECT id FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`,
          [input.parentId, tenantId],
        );
        if (parent.rowCount === 0) throw new BadRequestException('Invalid parent category');
      }
      const result = await client.query(
        `INSERT INTO public.asset_categories
           (tenant_id, category_name, parent_id, description, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [
          tenantId,
          input.categoryName.trim(),
          input.parentId ?? null,
          input.description ?? null,
          input.status ?? 'active',
        ],
      );
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'create_category',
        recordId: result.rows[0].id,
        newValues: result.rows[0],
      });
      return { message: 'Category created successfully', category: result.rows[0] };
    });
  }

  async updateCategory(tenantId: string, id: string, input: any, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) throw new NotFoundException('Category not found');

      if (input.categoryName !== undefined && !input.categoryName?.trim()) {
        throw new BadRequestException('Category name cannot be empty');
      }
      if (input.parentId) {
        if (input.parentId === id) {
          throw new BadRequestException('A category cannot be its own parent');
        }
        const parent = await client.query(
          `SELECT id FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`,
          [input.parentId, tenantId],
        );
        if (parent.rowCount === 0) throw new BadRequestException('Invalid parent category');
      }

      const result = await client.query(
        `UPDATE public.asset_categories
         SET category_name = $1, parent_id = $2, description = $3, status = $4,
             updated_at = NOW()
         WHERE id = $5 AND tenant_id = $6 RETURNING *`,
        [
          input.categoryName?.trim() ?? existing.rows[0].category_name,
          input.parentId !== undefined ? input.parentId : existing.rows[0].parent_id,
          input.description !== undefined ? input.description : existing.rows[0].description,
          input.status ?? existing.rows[0].status,
          id,
          tenantId,
        ],
      );
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'update_category',
        recordId: id,
        oldValues: existing.rows[0],
        newValues: result.rows[0],
      });
      return { message: 'Category updated successfully', category: result.rows[0] };
    });
  }

  async deleteCategory(tenantId: string, id: string, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) throw new NotFoundException('Category not found');
      try {
        await client.query(`DELETE FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException('Category is in use and cannot be deleted');
        throw error;
      }
      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'master_data',
        action: 'delete_category',
        recordId: id,
        oldValues: existing.rows[0],
      });
      return { message: 'Category deleted successfully' };
    });
  }
}
