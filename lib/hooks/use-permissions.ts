"use client";

import { useSession } from "next-auth/react";
import { PermissionScope } from "@/lib/permissions/constants";
import type { PermissionsMap } from "@/lib/permissions/types";

/**
 * Client-side hook for checking permissions from the session.
 *
 * Usage:
 * ```tsx
 * const { can, scopeFor, canManage, isClientRole, roleLevel } = usePermissions();
 *
 * if (can("projects", "create")) { ... }
 * if (scopeFor("reports", "view") === "OWN") { ... }
 * if (canManage(targetUserLevel)) { ... }
 * ```
 */
export function usePermissions() {
  const { data: session } = useSession();

  const permissions: PermissionsMap = session?.user?.permissions ?? {};
  const roleLevel: number = session?.user?.roleLevel ?? 0;
  const roleName: string = session?.user?.roleName ?? "";
  const roleSlug: string = session?.user?.roleSlug ?? "";
  const isClientRole: boolean = session?.user?.isClientRole ?? false;

  /**
   * Check if the user has permission for a module:action (scope is ALL or OWN).
   */
  function can(module: string, action: string): boolean {
    const key = `${module}:${action}`;
    const scope = permissions[key];
    return scope === PermissionScope.ALL || scope === PermissionScope.OWN;
  }

  /**
   * Get the scope for a module:action. Returns NONE if not found.
   */
  function scopeFor(module: string, action: string): PermissionScope {
    const key = `${module}:${action}`;
    return (permissions[key] as PermissionScope) ?? PermissionScope.NONE;
  }

  /**
   * Check if the current user can manage a user at the given level.
   * Only users with a higher level can manage users at a lower level.
   */
  function canManage(targetLevel: number): boolean {
    return roleLevel > targetLevel;
  }

  return {
    can,
    scopeFor,
    canManage,
    permissions,
    roleLevel,
    roleName,
    roleSlug,
    isClientRole,
    session,
  };
}
