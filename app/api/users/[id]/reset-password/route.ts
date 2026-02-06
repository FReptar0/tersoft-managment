import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, canManageUser } from "@/lib/permissions"
import bcrypt from "bcryptjs"
import { sendPasswordResetEmail, generateTemporaryPassword } from "@/lib/email-service"

/**
 * POST /api/users/[id]/reset-password
 * Resets a user's password and sends them a new temporary password
 * Uses role level hierarchy: can only reset passwords for users with lower role level
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("users", "reset_password")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: userId } = await params

    // Prevent self password reset (should use change password instead)
    if (userId === session.user.id) {
      return NextResponse.json(
        { error: "Cannot reset your own password. Use change password instead." },
        { status: 400 }
      )
    }

    // Fetch the user whose password will be reset with their dynamic role
    const userToReset = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      include: {
        dynamicRole: {
          select: { id: true, level: true, slug: true, isClientRole: true },
        },
      },
    })

    if (!userToReset) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // CLIENT users are managed separately via clients page
    if (userToReset.dynamicRole?.isClientRole) {
      return NextResponse.json(
        { error: "Client user passwords are managed through the clients page" },
        { status: 400 }
      )
    }

    // Level-based permission check
    const currentUserLevel = session.user.roleLevel || 0
    const targetUserLevel = userToReset.dynamicRole?.level || 0

    if (!canManageUser(currentUserLevel, targetUserLevel)) {
      return NextResponse.json(
        { error: "You don't have permission to reset this user's password" },
        { status: 403 }
      )
    }

    // Generate new temporary password
    const temporaryPassword = generateTemporaryPassword()
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10)

    // Update user password and force password change
    await prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        mustChangePassword: true,
      },
    })

    // Send password reset email
    const emailResult = await sendPasswordResetEmail({
      to: userToReset.email,
      name: userToReset.name,
      temporaryPassword,
      role: userToReset.role,
    })

    if (!emailResult.success) {
      console.error("Failed to send password reset email:", emailResult.error)
    }

    return NextResponse.json({
      message: "Password reset successfully",
      temporaryPassword, // Return to show in UI
      emailSent: emailResult.success,
    })
  } catch (error) {
    console.error("Error resetting password:", error)
    return NextResponse.json(
      { error: "Failed to reset password" },
      { status: 500 }
    )
  }
}
