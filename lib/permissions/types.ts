import { PermissionScope } from "./constants";

/**
 * Permissions as stored in JWT/session: a flat map of "module:action" -> scope.
 */
export type PermissionsMap = Record<string, PermissionScope>;

/**
 * Session user with permission info (matches what's in the JWT).
 */
export interface SessionUserPermissions {
  id: string;
  email: string;
  name: string;
  permissions: PermissionsMap;
  roleSlug: string;
  roleName: string;
  roleLevel: number;
  isClientRole: boolean;
  clientId?: string;
  clientType?: string;
  isPrimaryContact?: boolean;
  mustChangePassword?: boolean;
  /** @deprecated Use roleSlug instead */
  role?: string;
  /** @deprecated Use permissions check instead */
  canDeletePublishedReports?: boolean;
}

/**
 * A role with its full permission entries, loaded from DB.
 */
export interface RoleWithPermissions {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  level: number;
  isSystemRole: boolean;
  isClientRole: boolean;
  rolePermissions: {
    scope: PermissionScope;
    permission: {
      module: string;
      action: string;
    };
  }[];
}

/**
 * A single entry in the permission matrix for display/editing.
 */
export interface PermissionMatrixEntry {
  module: string;
  action: string;
  scope: PermissionScope;
  description?: string;
  permissionId: string;
}

/**
 * Role summary for lists (without full permission details).
 */
export interface RoleSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  level: number;
  isSystemRole: boolean;
  isClientRole: boolean;
  _count: {
    users: number;
  };
}
