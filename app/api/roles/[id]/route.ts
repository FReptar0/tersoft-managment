import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, canManageUser } from "@/lib/permissions"

/**
 * GET /api/roles/[id]
 * Gets a single role with its permissions.
 * Requires: users:view permission
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("users", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id } = await params

    const role = await prisma.role.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: { users: true },
        },
      },
    })

    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 })
    }

    // Transform to a more usable format
    const permissions: Record<string, string> = {}
    role.rolePermissions.forEach((rp) => {
      const key = `${rp.permission.module}:${rp.permission.action}`
      permissions[key] = rp.scope
    })

    return NextResponse.json({
      id: role.id,
      name: role.name,
      slug: role.slug,
      description: role.description,
      level: role.level,
      isSystemRole: role.isSystemRole,
      isClientRole: role.isClientRole,
      receivesWeeklySummary: role.receivesWeeklySummary,
      userCount: role._count.users,
      permissions,
    })
  } catch (error) {
    console.error("Error fetching role:", error)
    return NextResponse.json({ error: "Failed to fetch role" }, { status: 500 })
  }
}

/**
 * PUT /api/roles/[id]
 * Updates a role's basic info (not permissions).
 * Requires: users:change_role permission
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

    const { id } = await params

    const role = await prisma.role.findUnique({ where: { id } })

    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 })
    }

    // Cannot modify roles at or above your level
    if (!canManageUser(currentUserLevel, role.level)) {
      return NextResponse.json(
        { error: "Cannot modify a role at or above your level" },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { name, description, level, receivesWeeklySummary } = body

    // Build update data
    const updateData: any = {}

    if (receivesWeeklySummary !== undefined) {
      updateData.receivesWeeklySummary = Boolean(receivesWeeklySummary)
    }

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2) {
        return NextResponse.json({ error: "Name must be at least 2 characters" }, { status: 400 })
      }

      // Check for duplicate name (excluding current role)
      const existingName = await prisma.role.findFirst({
        where: { name: name.trim(), id: { not: id } },
      })
      if (existingName) {
        return NextResponse.json({ error: "A role with this name already exists" }, { status: 409 })
      }

      updateData.name = name.trim()
    }

    if (description !== undefined) {
      updateData.description = description?.trim() || null
    }

    if (level !== undefined) {
      if (typeof level !== "number" || level < 0 || level > 100) {
        return NextResponse.json({ error: "Level must be between 0 and 100" }, { status: 400 })
      }

      // Cannot set level at or above your own
      if (!canManageUser(currentUserLevel, level)) {
        return NextResponse.json(
          { error: "Cannot set role level at or above your own" },
          { status: 403 }
        )
      }

      updateData.level = level
    }

    // Slug and isSystemRole cannot be changed
    // isClientRole cannot be changed for system roles

    const updatedRole = await prisma.role.update({
      where: { id },
      data: updateData,
    })

    return NextResponse.json(updatedRole)
  } catch (error) {
    console.error("Error updating role:", error)
    return NextResponse.json({ error: "Failed to update role" }, { status: 500 })
  }
}

/**
 * DELETE /api/roles/[id]
 * Deletes a custom role (system roles cannot be deleted).
 * Requires: users:change_role permission
 */
export async function DELETE(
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

    const { id } = await params

    const role = await prisma.role.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true } },
      },
    })

    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 })
    }

    // Cannot delete system roles
    if (role.isSystemRole) {
      return NextResponse.json({ error: "System roles cannot be deleted" }, { status: 403 })
    }

    // Cannot delete roles at or above your level
    if (!canManageUser(currentUserLevel, role.level)) {
      return NextResponse.json(
        { error: "Cannot delete a role at or above your level" },
        { status: 403 }
      )
    }

    // Cannot delete roles that have users assigned
    if (role._count.users > 0) {
      return NextResponse.json(
        { error: `Cannot delete role with ${role._count.users} user(s) assigned. Reassign users first.` },
        { status: 400 }
      )
    }

    // Delete role (rolePermissions will cascade delete)
    await prisma.role.delete({ where: { id } })

    return NextResponse.json({ message: "Role deleted successfully" })
  } catch (error) {
    console.error("Error deleting role:", error)
    return NextResponse.json({ error: "Failed to delete role" }, { status: 500 })
  }
}
