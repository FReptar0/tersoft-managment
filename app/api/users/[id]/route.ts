import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, hasPermission, canManageUser } from "@/lib/permissions"
import bcrypt from "bcryptjs"

/**
 * PATCH /api/users/[id]
 * Updates user information
 * Uses role level hierarchy: can only edit users with lower role level
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("users", "edit")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: userId } = await params

    // Fetch the user to be updated with their dynamic role
    const userToUpdate = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      include: {
        dynamicRole: {
          select: { id: true, level: true, slug: true },
        },
      },
    })

    if (!userToUpdate) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Level-based permission check
    const currentUserLevel = session.user.roleLevel || 0
    const targetUserLevel = userToUpdate.dynamicRole?.level || 0

    if (!canManageUser(currentUserLevel, targetUserLevel)) {
      return NextResponse.json(
        { error: "You don't have permission to edit this user" },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { name, email, role, roleId: newRoleId, password, canDeletePublishedReports } = body

    // Validate email format if provided
    if (email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(email)) {
        return NextResponse.json(
          { error: "Invalid email format" },
          { status: 400 }
        )
      }

      // Check if email is already taken by another non-deleted user
      if (email !== userToUpdate.email) {
        const existingUser = await prisma.user.findFirst({
          where: {
            email,
            deletedAt: null,
            id: { not: userId },
          },
        })

        if (existingUser) {
          return NextResponse.json(
            { error: "Email is already in use" },
            { status: 409 }
          )
        }
      }
    }

    // Role change validation
    if (newRoleId || role) {
      if (!hasPermission(session, "users", "change_role")) {
        return NextResponse.json(
          { error: "You don't have permission to change user roles" },
          { status: 403 }
        )
      }

      // If changing role, verify the target role level is manageable
      let targetRoleForChange = null
      if (newRoleId) {
        targetRoleForChange = await prisma.role.findUnique({ where: { id: newRoleId } })
      } else if (role) {
        const slugMap: Record<string, string> = {
          SUPERADMIN: "superadmin",
          ADMIN: "admin",
          SUPERVISOR: "supervisor",
          CONSULTANT: "consultant",
          CLIENT: "client",
        }
        const slug = slugMap[role]
        if (slug) {
          targetRoleForChange = await prisma.role.findUnique({ where: { slug } })
        }
      }

      if (targetRoleForChange && !canManageUser(currentUserLevel, targetRoleForChange.level)) {
        return NextResponse.json(
          { error: "You cannot assign a role at or above your level" },
          { status: 403 }
        )
      }
    }

    // Prepare update data
    const updateData: any = {}

    if (name) updateData.name = name
    if (email) updateData.email = email
    if (password) {
      if (password.length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters" },
          { status: 400 }
        )
      }
      updateData.password = await bcrypt.hash(password, 10)
    }

    // Handle role change
    if (newRoleId) {
      updateData.roleId = newRoleId
      // Also update legacy role field for backward compatibility
      const newRole = await prisma.role.findUnique({ where: { id: newRoleId } })
      if (newRole) {
        const legacyMap: Record<string, string> = {
          superadmin: "SUPERADMIN",
          admin: "ADMIN",
          supervisor: "SUPERVISOR",
          consultant: "CONSULTANT",
          client: "CLIENT",
        }
        if (legacyMap[newRole.slug]) {
          updateData.role = legacyMap[newRole.slug]
        }
      }
    } else if (role && hasPermission(session, "users", "change_role")) {
      updateData.role = role
      // Also update roleId for the new system
      const slugMap: Record<string, string> = {
        SUPERADMIN: "superadmin",
        ADMIN: "admin",
        SUPERVISOR: "supervisor",
        CONSULTANT: "consultant",
        CLIENT: "client",
      }
      const slug = slugMap[role]
      if (slug) {
        const roleRecord = await prisma.role.findUnique({ where: { slug } })
        if (roleRecord) {
          updateData.roleId = roleRecord.id
        }
      }
    }

    // canDeletePublishedReports - legacy field, still supported during transition
    if (typeof canDeletePublishedReports === "boolean") {
      updateData.canDeletePublishedReports = canDeletePublishedReports
    }

    // Update user
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        roleId: true,
        dynamicRole: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        createdAt: true,
      },
    })

    return NextResponse.json(updatedUser)
  } catch (error) {
    console.error("Error updating user:", error)
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/users/[id]
 * Soft deletes a user
 * Uses role level hierarchy: can only delete users with lower role level
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("users", "delete")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: userId } = await params

    // Prevent self-deletion
    if (userId === session.user.id) {
      return NextResponse.json(
        { error: "Cannot delete your own account" },
        { status: 400 }
      )
    }

    // Fetch the user to be deleted with their dynamic role
    const userToDelete = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      include: {
        dynamicRole: {
          select: { id: true, level: true, slug: true },
        },
      },
    })

    if (!userToDelete) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Level-based permission check
    const currentUserLevel = session.user.roleLevel || 0
    const targetUserLevel = userToDelete.dynamicRole?.level || 0

    if (!canManageUser(currentUserLevel, targetUserLevel)) {
      return NextResponse.json(
        { error: "You don't have permission to delete this user" },
        { status: 403 }
      )
    }

    // Soft delete the user
    await prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    })

    return NextResponse.json({ message: "User deleted successfully" })
  } catch (error) {
    console.error("Error deleting user:", error)
    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    )
  }
}
