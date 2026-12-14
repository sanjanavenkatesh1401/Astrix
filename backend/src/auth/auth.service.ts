
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class AuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async login(
    tenantCode: string,
    email: string,
    password: string,
  ) {
    if (
      !tenantCode?.trim() ||
      !email?.trim() ||
      !password
    ) {
      throw new UnauthorizedException(
        'Invalid organization code, email or password',
      );
    }

    const pool = this.databaseService.getPool();

    const result = await pool.query(
      `
      SELECT *
      FROM public.auth_get_login_record($1, $2)
      `,
      [tenantCode.trim(), email.trim()],
    );

    const user = result.rows[0];

    if (!user || user.account_status !== 'active') {
      throw new UnauthorizedException(
        'Invalid organization code, email or password',
      );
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
      await pool.query(
        `SELECT public.auth_record_login_failure($1)`,
        [user.user_id],
      );

      throw new UnauthorizedException(
        'Invalid organization code, email or password',
      );
    }

    await pool.query(
      `SELECT public.auth_reset_login_failures($1)`,
      [user.user_id],
    );

    const payload = {
      sub: user.user_id,
      tenantId: user.tenant_id,
      email: user.email,
    };

    const accessToken = await this.jwtService.signAsync(
      payload,
    );

    return {
      message: 'Login successful',
      accessToken,
      tokenType: 'Bearer',
      expiresIn: '15m',
      user: {
        id: user.user_id,
        name: user.name,
        email: user.email,
        tenantId: user.tenant_id,
      },
    };
  }
}
