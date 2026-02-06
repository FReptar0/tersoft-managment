import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, canManageUser } from "@/lib/permissions"
import { PermissionScope as PrismaPermissionScope } from "@prisma/client"

/**
 * PUT /api/roles/[id]/permissions
 * Bulk update permissions for a role.
 * Requires: users:change_role permission
 *
 * Body format:
 * {
 *   permissions: {
 *     "projects:view": "ALL",
 *     "projects:create": "OWN",
 *     "reports:delete": "NONE",
 *     ...
 *   }
 * }
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("users", "change_role")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult
    const currentUserLevel = session.user.roleLevel || 0

    const { id: roleId } = await params

    const role = await prisma.role.findUnique({ where: { id: roleId } })

    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 })
    }

    // Cannot modify permissions for roles at or above your level
    if (!canManageUser(currentUserLevel, role.level)) {
      return NextResponse.json(
        { error: "Cannot modify permissions for a role at or above your level" },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { permissions } = body

    if (!permissions || typeof permissions !== "object") {
      return NextResponse.json(
        { error: "permissions object is required" },
        { status: 400 }
      )
    }

    // Validate all permission keys and scopes
    const validScopes = ["ALL", "OWN", "NONE"]
    const permissionUpdates: Array<{ module: string; action: string; scope: PrismaPermissionScope }> = []

    for (const [key, scope] of Object.entries(permissions)) {
      const [module, action] = key.split(":")
      if (!module || !action) {
        return NextResponse.json(
          { error: `Invalid permission key format: ${key}. Expected "module:action"` },
          { status: 400 }
        )
      }

      if (!validScopes.includes(scope as string)) {
        return NextResponse.json(
          { error: `Invalid scope for ${key}: ${scope}. Must be ALL, OWN, or NONE` },
          { status: 400 }
        )
      }

      permissionUpdates.push({ module, action, scope: scope as PrismaPermissionScope })
    }

    // Perform updates in a transaction
    await prisma.$transaction(async (tx) => {
      for (const update of permissionUpdates) {
        // Find the permission record
        const permission = await tx.permission.findUnique({
          where: {
            module_action: {
              module: update.module,
              action: update.action,
            },
          },
        })

        if (!permission) {
          // Skip unknown permissions (they may not exist in this deployment)
          console.warn(`Permission not found: ${update.module}:${update.action}`)
          continue
        }

        // Upsert the role permission
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId,
              permissionId: permission.id,
            },
          },
          create: {
            roleId,
            permissionId: permission.id,
            scope: update.scope,
          },
          update: {
            scope: update.scope,
          },
        })
      }
    })

    // Fetch updated role with permissions
    const updatedRole = await prisma.role.findUnique({
      where: { id: roleId },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
      },
    })

    // Transform to response format
    const updatedPermissions: Record<string, string> = {}
    updatedRole?.rolePermissions.forEach((rp) => {
      const key = `${rp.permission.module}:${rp.permission.action}`
      updatedPermissions[key] = rp.scope
    })

    return NextResponse.json({
      message: "Permissions updated successfully",
      permissions: updatedPermissions,
    })
  } catch (error) {
    console.error("Error updating role permissions:", error)
    return NextResponse.json({ error: "Failed to update permissions" }, { status: 500 })
  }
}
