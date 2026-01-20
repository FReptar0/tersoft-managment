import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import bcrypt from "bcryptjs"
import { sendPasswordResetEmail, generateTemporaryPassword } from "@/lib/email-service"

/**
 * POST /api/users/[id]/reset-password
 * Resets a user's password and sends them a new temporary password
 * Role-based permissions:
 * - SUPERADMIN can reset for everyone (ADMIN, SUPERVISOR, CONSULTANT)
 * - ADMIN can reset for SUPERVISOR and CONSULTANT
 * - SUPERVISOR can reset for CONSULTANT only
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: userId } = await params

    // Only SUPERADMIN, ADMIN and SUPERVISOR can reset passwords
    if (session.user.role !== "SUPERADMIN" && session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can reset passwords" },
        { status: 403 }
      )
    }

    // Fetch the user whose password will be reset
    const userToReset = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
    })

    if (!userToReset) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // CLIENT users are managed separately via clients page
    if (userToReset.role === "CLIENT") {
      return NextResponse.json(
        { error: "Client user passwords are managed through the clients page" },
        { status: 400 }
      )
    }

    // SUPERADMIN cannot have their password reset (there's only ONE)
    if (userToReset.role === "SUPERADMIN") {
      return NextResponse.json(
        { error: "Cannot reset SUPERADMIN password" },
        { status: 403 }
      )
    }

    // Permission check based on role
    if (session.user.role === "SUPERVISOR") {
      // SUPERVISOR can only reset CONSULTANT passwords
      if (userToReset.role !== "CONSULTANT") {
        return NextResponse.json(
          { error: "Supervisors can only reset passwords for consultants" },
          { status: 403 }
        )
      }
    } else if (session.user.role === "ADMIN") {
      // ADMIN can reset SUPERVISOR and CONSULTANT passwords (not ADMIN or SUPERADMIN)
      if (userToReset.role !== "SUPERVISOR" && userToReset.role !== "CONSULTANT") {
        return NextResponse.json(
          { error: "Admins can only reset passwords for supervisors and consultants" },
          { status: 403 }
        )
      }
    }
    // SUPERADMIN can reset anyone's password (except another SUPERADMIN - checked above)

    // Prevent self password reset (should use change password instead)
    if (userId === session.user.id) {
      return NextResponse.json(
        { error: "Cannot reset your own password. Use change password instead." },
        { status: 400 }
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
      // Don't fail the request if email fails, but log it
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
