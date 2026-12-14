
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const authHeader = request.headers.authorization;

    if (
      !authHeader ||
      !authHeader.startsWith('Bearer ')
    ) {
      throw new UnauthorizedException(
        'Authentication token is required',
      );
    }

    const token = authHeader.substring(7).trim();

    if (!token) {
      throw new UnauthorizedException(
        'Authentication token is required',
      );
    }

    try {
      const payload = await this.jwtService.verifyAsync(token);

      if (
        !payload.sub ||
        !payload.tenantId ||
        !payload.email
      ) {
        throw new UnauthorizedException(
          'Invalid authentication token',
        );
      }

      request.user = {
        id: payload.sub,
        tenantId: payload.tenantId,
        email: payload.email,
      };

      return true;
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired authentication token',
      );
    }
  }
}
