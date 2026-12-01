import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { getAuthOptions } from '../auth/auth.js';

@Injectable()
export class BusinessOriginGuard implements CanActivate {
  private readonly trustedOrigins = getAuthOptions().trustedOrigins;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      return true;
    }

    // Configuration contains canonical HTTP(S) origins, so exact membership also rejects malformed headers.
    const origin = request.headers.origin;
    if (typeof origin !== 'string' || !this.trustedOrigins.includes(origin)) {
      throw new ForbiddenException('A trusted Origin header is required');
    }

    return true;
  }
}
