import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import bcrypt from "bcryptjs"
import { UserRole } from "@prisma/client"

/**
 * PATCH /api/users/[id]
 * Updates user information
 * - SUPERADMIN can update any user including ADMIN
 * - ADMIN can update SUPERVISOR and CONSULTANT users (not ADMIN or SUPERADMIN)
 * - SUPERVISOR can only update CONSULTANT users
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: userId } = await params

    // Only SUPERADMIN, ADMIN and SUPERVISOR can update users
    if (session.user.role !== "SUPERADMIN" && session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can update users" },
        { status: 403 }
      )
    }

    // Fetch the user to be updated
    const userToUpdate = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
    })

    if (!userToUpdate) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Permission check based on role
    if (session.user.role === "SUPERVISOR") {
      // SUPERVISOR can only update CONSULTANT users
      if (userToUpdate.role !== "CONSULTANT") {
        return NextResponse.json(
          { error: "Supervisors can only update consultant users" },
          { status: 403 }
        )
      }
    } else if (session.user.role === "ADMIN") {
      // ADMIN cannot update ADMIN or SUPERADMIN users
      if (userToUpdate.role === "ADMIN" || userToUpdate.role === "SUPERADMIN") {
        return NextResponse.json(
          { error: "Admins cannot update administrator or superadmin users" },
          { status: 403 }
        )
      }
    }
    // SUPERADMIN can update anyone (no restrictions)

    const body = await request.json()
    const { name, email, role, password, canDeletePublishedReports } = body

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
            id: { not: userId }, // Exclude current user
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
    if (role && role !== userToUpdate.role) {
      // SUPERVISOR can't change roles
      if (session.user.role === "SUPERVISOR") {
        return NextResponse.json(
          { error: "Supervisors cannot change user roles" },
          { status: 403 }
        )
      }

      // ADMIN can only set SUPERVISOR or CONSULTANT roles (not ADMIN or SUPERADMIN)
      if (session.user.role === "ADMIN") {
        if (role !== "SUPERVISOR" && role !== "CONSULTANT") {
          return NextResponse.json(
            { error: "Invalid role. Admins can only set SUPERVISOR or CONSULTANT" },
            { status: 403 }
          )
        }
      }
      // SUPERADMIN can set any role (no restrictions)
    }

    // Prepare update data
    const updateData: {
      name?: string
      email?: string
      role?: UserRole
      password?: string
      canDeletePublishedReports?: boolean
    } = {}

    if (name) updateData.name = name
    if (email) updateData.email = email
    if (role && (session.user.role === "SUPERADMIN" || session.user.role === "ADMIN")) updateData.role = role as UserRole
    if (password) {
      if (password.length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters" },
          { status: 400 }
        )
      }
      updateData.password = await bcrypt.hash(password, 10)
    }
    // Only SUPERADMIN and ADMIN can change this permission, and only for SUPERVISOR users
    if (typeof canDeletePublishedReports === "boolean" && (session.user.role === "SUPERADMIN" || session.user.role === "ADMIN") && userToUpdate.role === "SUPERVISOR") {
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
 * - SUPERADMIN can delete any user (except themselves)
 * - ADMIN can delete SUPERVISOR and CONSULTANT users (not ADMIN or SUPERADMIN)
 * - SUPERVISOR can only delete CONSULTANT users
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: userId } = await params

    // Only SUPERADMIN, ADMIN and SUPERVISOR can delete users
    if (session.user.role !== "SUPERADMIN" && session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can delete users" },
        { status: 403 }
      )
    }

    // Fetch the user to be deleted
    const userToDelete = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
    })

    if (!userToDelete) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // SUPERADMIN cannot be deleted by anyone (there's only ONE SUPERADMIN)
    if (userToDelete.role === "SUPERADMIN") {
      return NextResponse.json(
        { error: "Cannot delete SUPERADMIN user. There can only be one SUPERADMIN in the system." },
        { status: 403 }
      )
    }

    // Permission check based on role
    if (session.user.role === "SUPERVISOR") {
      // SUPERVISOR can only delete CONSULTANT users
      if (userToDelete.role !== "CONSULTANT") {
        return NextResponse.json(
          { error: "Supervisors can only delete consultant users" },
          { status: 403 }
        )
      }
    } else if (session.user.role === "ADMIN") {
      // ADMIN cannot delete other ADMIN users
      if (userToDelete.role === "ADMIN") {
        return NextResponse.json(
          { error: "Admins cannot delete other administrator users" },
          { status: 403 }
        )
      }
    }
    // SUPERADMIN can delete anyone except another SUPERADMIN (checked above)

    // Prevent self-deletion
    if (userId === session.user.id) {
      return NextResponse.json(
        { error: "Cannot delete your own account" },
        { status: 400 }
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
