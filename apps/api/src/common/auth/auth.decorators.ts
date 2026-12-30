import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthContext, PrincipalType, RequestWithAuth, RouteScopeType } from './auth.types';

export const META_PUBLIC = 'petcare:public';
export const META_ROUTE_SCOPE = 'petcare:route_scope';
export const META_PERMISSION = 'petcare:permission';
export const META_ENTITLEMENT = 'petcare:entitlement';
export const META_PRINCIPAL_SURFACE = 'petcare:principal_surface';
export const META_ALLOW_INACTIVE_BRANCH = 'petcare:allow_inactive_branch';

export interface EntitlementRequirement {
  featureCode: string;
  allowReadOnlyOnLapse?: boolean;
}

export const PublicEndpoint = () => SetMetadata(META_PUBLIC, true);

export const RouteScope = (scope: RouteScopeType) => SetMetadata(META_ROUTE_SCOPE, scope);

export const RequirePermission = (permissionCode: string | readonly string[]) =>
  SetMetadata(META_PERMISSION, permissionCode);

export const RequireEntitlement = (
  featureCode: string,
  options: { allowReadOnlyOnLapse?: boolean } = {},
) =>
  SetMetadata<string, EntitlementRequirement>(META_ENTITLEMENT, {
    featureCode,
    allowReadOnlyOnLapse: options.allowReadOnlyOnLapse ?? false,
  });

export const PrincipalSurface = (surface: PrincipalType | 'ANY') =>
  SetMetadata(META_PRINCIPAL_SURFACE, surface);

export const AllowInactiveBranch = () => SetMetadata(META_ALLOW_INACTIVE_BRANCH, true);

export const CurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const req = ctx.switchToHttp().getRequest<RequestWithAuth>();
    if (!req.auth) {
      throw new Error('Konteks autentikasi tidak ditemukan pada rute terproteksi.');
    }
    return req.auth;
  },
);
