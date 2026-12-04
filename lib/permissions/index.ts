export {
  MODULES,
  ACTIONS,
  MODULE_ACTIONS,
  PermissionScope,
  PERMISSION_DESCRIPTIONS,
  MODULE_LABELS,
  ACTION_LABELS,
} from "./constants";
export type { Module, Action } from "./constants";
export type {
  PermissionsMap,
  SessionUserPermissions,
  RoleWithPermissions,
  PermissionMatrixEntry,
  RoleSummary,
} from "./types";
export {
  getPermissionScope,
  hasPermission,
  hasAllScope,
  canManageUser,
  getOwnershipFilter,
  getClientFilter,
  requirePermission,
  requireAuth,
  getRequestSession,
} from "./check";
export { resolveUserRole, resolveUserPermissions } from "./resolve";
