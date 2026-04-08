import { prisma } from "@/lib/prisma";
import { PermissionScope } from "./constants";
import type { PermissionsMap, RoleWithPermissions } from "./types";

/**
 * Loads a role with all its permission entries from the database.
 */
export async function resolveUserRole(
  roleId: string
): Promise<RoleWithPermissions> {
  const role = await prisma.role.findUniqueOrThrow({
    where: { id: roleId },
    include: {
      rolePermissions: {
        include: {
          permission: {
            select: {
              module: true,
              action: true,
            },
          },
        },
      },
    },
  });

  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
    description: role.description,
    level: role.level,
    isSystemRole: role.isSystemRole,
    isClientRole: role.isClientRole,
    rolePermissions: role.rolePermissions.map((rp) => ({
      scope: rp.scope as PermissionScope,
      permission: {
        module: rp.permission.module,
        action: rp.permission.action,
      },
    })),
  };
}

/**
 * Resolves all permissions for a role into a flat map for JWT storage.
 * Only includes permissions with scope ALL or OWN (skips NONE).
 * Format: { "module:action": "ALL" | "OWN" }
 */
export async function resolveUserPermissions(
  roleId: string
): Promise<PermissionsMap> {
  const rolePermissions = await prisma.rolePermission.findMany({
    where: {
      roleId,
      scope: { not: "NONE" },
    },
    include: {
      permission: {
        select: {
          module: true,
          action: true,
        },
      },
    },
  });

  const permissions: PermissionsMap = {};
  for (const rp of rolePermissions) {
    const key = `${rp.permission.module}:${rp.permission.action}`;
    permissions[key] = rp.scope as PermissionScope;
  }

  return permissions;
}
