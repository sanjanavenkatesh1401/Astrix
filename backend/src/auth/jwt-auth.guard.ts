import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly databaseService: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication token is required');
    }

    const token = authHeader.substring(7).trim();

    if (!token) {
      throw new UnauthorizedException('Authentication token is required');
    }

    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    if (!payload?.sub || !payload?.tenantId) {
      throw new UnauthorizedException('Invalid authentication token');
    }

    // Load the live user record so deactivation and permission changes apply at once.
    const result = await this.databaseService.getPool().query(
      `
      SELECT
        u.id,
        u.tenant_id,
        u.name,
        u.email,
        u.status,
        u.account_expiry_date,
        u.department_id,
        u.designation,
        d.name AS department_name,
        u.location_id,
        t.tenant_code,
        t.organization_name,
        t.status AS tenant_status,
        COALESCE((
          SELECT json_agg(DISTINCT r.role_name)
          FROM public.user_roles ur
          INNER JOIN public.roles r
            ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
          WHERE ur.user_id = u.id
        ), '[]'::json) AS roles,
        COALESCE((
          SELECT json_agg(DISTINCT p.permission_code)
          FROM public.user_roles ur
          INNER JOIN public.role_permissions rp ON rp.role_id = ur.role_id
          INNER JOIN public.permissions p ON p.id = rp.permission_id
          WHERE ur.user_id = u.id
        ), '[]'::json) AS permissions
      FROM public.users u
      INNER JOIN public.tenants t ON t.id = u.tenant_id
      LEFT JOIN public.departments d
        ON d.id = u.department_id AND d.tenant_id = u.tenant_id
      WHERE u.id = $1 AND u.tenant_id = $2
      `,
      [payload.sub, payload.tenantId],
    );

    const user = result.rows[0];

    if (
      !user ||
      user.status !== 'active' ||
      user.tenant_status !== 'active' ||
      (user.account_expiry_date &&
        new Date(user.account_expiry_date).getTime() <
          new Date(new Date().toDateString()).getTime())
    ) {
      throw new UnauthorizedException('Account is not active');
    }

    request.user = {
      id: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      name: user.name,
      departmentId: user.department_id,
      departmentName: user.department_name ?? null,
      designation: user.designation ?? null,
      locationId: user.location_id,
      tenantCode: user.tenant_code,
      organizationName: user.organization_name,
      roles: Array.isArray(user.roles) ? user.roles : [],
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
    };

    return true;
  }
}
