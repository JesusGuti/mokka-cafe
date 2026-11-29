import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { AuthTokenPayload } from '../../domain/ports/token-generator';

/**
 * Payload del token que `JwtAuthGuard` dejó en `request.user`. Solo se puede
 * usar en rutas protegidas (no `@Public()`), donde siempre existe.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthTokenPayload => {
    const { user } = context.switchToHttp().getRequest<Request>();
    return user as AuthTokenPayload;
  },
);
