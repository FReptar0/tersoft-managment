import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { PermissionScope } from "./constants";
import type { PermissionsMap } from "./types";

/**
 * Gets the permission scope for a module:action from the session.
 * Returns NONE if the permission isn't found.
 */
export function getPermissionScope(
  session: any,
  module: string,
  action: string
): PermissionScope {
  const permissions: PermissionsMap | undefined = session?.user?.permissions;
  if (!permissions) return PermissionScope.NONE;
  const key = `${module}:${action}`;
  return (permissions[key] as PermissionScope) || PermissionScope.NONE;
}

/**
 * Checks if the session user has a permission (scope is ALL or OWN).
 */
export function hasPermission(
  session: any,
  module: string,
  action: string
): boolean {
  const scope = getPermissionScope(session, module, action);
  return scope !== PermissionScope.NONE;
}

/**
 * Checks if the session user has ALL scope for a permission.
 */
export function hasAllScope(
  session: any,
  module: string,
  action: string
): boolean {
  return getPermissionScope(session, module, action) === PermissionScope.ALL;
}

/**
 * Checks if a user can manage (edit/delete/reset) another user based on role level.
 * A user can only manage users with a LOWER role level.
 */
export function canManageUser(
  currentUserLevel: number,
  targetUserLevel: number
): boolean {
  return currentUserLevel > targetUserLevel;
}

/**
 * Returns a Prisma where filter for ownership-scoped queries.
 * - ALL scope: no filter (returns empty object)
 * - OWN scope: filters by the ownership field
 * - NONE scope: should not reach here (caller should check permission first)
 */
export function getOwnershipFilter(
  session: any,
  module: string,
  action: string,
  ownerField: string = "consultantId"
): Record<string, any> {
  const scope = getPermissionScope(session, module, action);
  if (scope === PermissionScope.ALL) return {};
  if (scope === PermissionScope.OWN) {
    return { [ownerField]: session.user.id };
  }
  // NONE -- caller should have blocked this
  return { [ownerField]: "__impossible_id__" };
}

/**
 * Returns a Prisma where filter for client-scoped queries.
 * If the user has isClientRole=true, filter by their clientId.
 */
export function getClientFilter(session: any): Record<string, any> {
  if (session?.user?.isClientRole && session.user.clientId) {
    return { clientId: session.user.clientId };
  }
  return {};
}

/**
 * Server-side permission gate for API routes.
 * Checks auth + a specific permission. Returns error response if denied.
 *
 * Usage:
 * ```ts
 * const permResult = await requirePermission('projects', 'create');
 * if (!permResult.authorized) {
 *   return NextResponse.json({ error: permResult.error }, { status: permResult.status });
 * }
 * const { session } = permResult;
 * ```
 */
export async function requirePermission(
  module: string,
  action: string
): Promise<
  | { authorized: true; session: any }
  | { authorized: false; error: string; status: number }
> {
  const session = await auth();
  if (!session) {
    return { authorized: false, error: "Unauthorized", status: 401 };
  }

  if (!hasPermission(session, module, action)) {
    return { authorized: false, error: "Forbidden", status: 403 };
  }

  return { authorized: true, session };
}

/**
 * Server-side auth gate that only checks authentication, not permissions.
 * Use this for endpoints that just need a logged-in user.
 */
export async function requireAuth(): Promise<
  | { authorized: true; session: any }
  | { authorized: false; error: string; status: number }
> {
  const session = await auth();
  if (!session) {
    return { authorized: false, error: "Unauthorized", status: 401 };
  }
  return { authorized: true, session };
}
