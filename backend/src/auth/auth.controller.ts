
import {
  Body,
  Controller,
  Post,
  UnauthorizedException,
} from '@nestjs/common';

import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  @Post('login')
  async login(
    @Body()
    body: {
      tenantCode: string;
      email: string;
      password: string;
    },
  ) {
    if (
      !body ||
      typeof body.tenantCode !== 'string' ||
      typeof body.email !== 'string' ||
      typeof body.password !== 'string'
    ) {
      throw new UnauthorizedException(
        'Organization code, email and password are required',
      );
    }

    return this.authService.login(
      body.tenantCode,
      body.email,
      body.password,
    );
  }
}
