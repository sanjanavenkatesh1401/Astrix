import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';
import * as bcrypt from 'bcryptjs';

const DEFAULT_EXPIRES_IN = '8h';

@Injectable()
export class AuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async login(tenantCode: string, email: string, password: string) {
    if (!tenantCode?.trim() || !email?.trim() || !password) {
      throw new UnauthorizedException(
        'Invalid organization code, email or password',
      );
    }

    const pool = this.databaseService.getPool();

    const result = await pool.query(
      `SELECT * FROM public.auth_get_login_record($1, $2)`,
      [tenantCode.trim(), email.trim()],
    );

    const user = result.rows[0];

    if (!user || user.account_status !== 'active' || !user.password_hash) {
      throw new UnauthorizedException(
        'Invalid organization code, email or password',
      );
    }

    if (
      user.account_expiry_date &&
      new Date(user.account_expiry_date).getTime() <
        new Date(new Date().toDateString()).getTime()
    ) {
      throw new UnauthorizedException('This account has expired');
    }

    if (
      user.locked_until &&
      new Date(user.locked_until).getTime() > Date.now()
    ) {
      throw new UnauthorizedException(
        'Account temporarily locked. Try again later.',
      );
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash,
    );

    if (!passwordMatches) {
      await pool.query(`SELECT public.auth_record_login_failure($1)`, [
        user.user_id,
      ]);

      throw new UnauthorizedException(
        'Invalid organization code, email or password',
      );
    }

    await pool.query(`SELECT public.auth_reset_login_failures($1)`, [
      user.user_id,
    ]);

    const payload = {
      sub: user.user_id,
      tenantId: user.tenant_id,
      email: user.email,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const profile = await this.loadProfile(user.user_id, user.tenant_id);

    return {
      message: 'Login successful',
      accessToken,
      tokenType: 'Bearer',
      expiresIn: process.env.JWT_EXPIRES_IN ?? DEFAULT_EXPIRES_IN,
      user: {
        id: user.user_id,
        name: user.name,
        email: user.email,
        tenantId: user.tenant_id,
        tenantCode: user.tenant_code,
        organizationName: user.organization_name,
        departmentId: profile.departmentId,
        departmentName: profile.departmentName,
        designation: profile.designation,
        roles: profile.roles,
        permissions: profile.permissions,
      },
    };
  }

  async getProfile(authenticatedUser: any) {
    const profile = await this.loadProfile(
      authenticatedUser.id,
      authenticatedUser.tenantId,
    );
    return {
      id: authenticatedUser.id,
      name: authenticatedUser.name,
      email: authenticatedUser.email,
      tenantId: authenticatedUser.tenantId,
      tenantCode: authenticatedUser.tenantCode,
      organizationName: authenticatedUser.organizationName,
      departmentId: authenticatedUser.departmentId ?? null,
      departmentName: profile.departmentName,
      designation: profile.designation,
      locationId: authenticatedUser.locationId ?? null,
      roles: profile.roles,
      permissions: profile.permissions,
    };
  }

  private async loadProfile(userId: string, tenantId: string) {
    const pool = this.databaseService.getPool();

    const rolesResult = await pool.query(
      `
      SELECT r.role_name
      FROM public.user_roles ur
      INNER JOIN public.roles r
        ON r.id = ur.role_id AND r.tenant_id = $2
      WHERE ur.user_id = $1
      ORDER BY r.role_name
      `,
      [userId, tenantId],
    );

    const permissionsResult = await pool.query(
      `
      SELECT DISTINCT p.permission_code
      FROM public.user_roles ur
      INNER JOIN public.role_permissions rp ON rp.role_id = ur.role_id
      INNER JOIN public.permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = $1
      ORDER BY p.permission_code
      `,
      [userId],
    );

    const profileResult = await pool.query(
      `
      SELECT u.designation, u.department_id, d.name AS department_name
      FROM public.users u
      LEFT JOIN public.departments d
        ON d.id = u.department_id AND d.tenant_id = u.tenant_id
      WHERE u.id = $1 AND u.tenant_id = $2
      `,
      [userId, tenantId],
    );

    return {
      roles: rolesResult.rows.map((r) => r.role_name as string),
      permissions: permissionsResult.rows.map(
        (r) => r.permission_code as string,
      ),
      designation: profileResult.rows[0]?.designation ?? null,
      departmentName: profileResult.rows[0]?.department_name ?? null,
      departmentId: profileResult.rows[0]?.department_id ?? null,
    };
  }
}
