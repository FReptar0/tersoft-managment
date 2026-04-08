import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import bcrypt from "bcryptjs"
import { sendAccessGrantedEmail, sendPasswordResetEmail } from "@/lib/email"

// Grant access to a contact (create user account)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("clients", "manage_access")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: clientId } = await params

    // For CLIENT role, verify user is primary contact of this client
    if (session.user.isClientRole) {
      if (session.user.clientId !== clientId || !session.user.isPrimaryContact) {
        return NextResponse.json(
          { error: "Only primary contacts can manage access" },
          { status: 403 }
        )
      }
    }

    const { contactId } = await request.json()

    // Get contact
    const contact = await prisma.clientContact.findUnique({
      where: { id: contactId, clientId }
    })

    if (!contact || !contact.email) {
      return NextResponse.json(
        { error: "Contact not found or has no email" },
        { status: 400 }
      )
    }

    // Check if contact already has active access
    if (contact.userId && !contact.accessRevokedAt) {
      return NextResponse.json(
        { error: "Contact already has active access" },
        { status: 400 }
      )
    }

    // Generate temporary password
    const temporaryPassword = Math.random().toString(36).slice(-8)
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10)

    let userId: string

    // If user account exists (was revoked), re-grant access and reset password
    if (contact.userId) {
      // Update existing user with new password
      await prisma.user.update({
        where: { id: contact.userId },
        data: {
          password: hashedPassword,
          mustChangePassword: true,
          email: contact.email, // Update email in case it changed
          name: contact.name, // Update name in case it changed
        }
      })
      userId = contact.userId
    } else {
      // Create new user account with dynamic role
      const clientRole = await prisma.role.findUnique({ where: { slug: "client" } })
      const user = await prisma.user.create({
        data: {
          email: contact.email,
          name: contact.name,
          password: hashedPassword,
          role: "CLIENT",
          roleId: clientRole?.id,
          mustChangePassword: true,
        }
      })
      userId = user.id
    }

    // Update contact to grant/re-grant access
    await prisma.clientContact.update({
      where: { id: contactId },
      data: {
        userId,
        accessGrantedAt: new Date(),
        accessRevokedAt: null,
      }
    })

    // Send welcome/restore email with temporary password
    const isRegranting = contact.userId !== null
    try {
      await sendAccessGrantedEmail(contact.email, contact.name, temporaryPassword, isRegranting)
    } catch (emailError) {
      console.error("Error sending access granted email:", emailError)
      // Don't fail the request if email fails
    }

    return NextResponse.json({
      message: "Access granted successfully",
      temporaryPassword // Return to show in UI (in production, only send via email)
    })
  } catch (error) {
    console.error("Error granting access:", error)
    return NextResponse.json(
      { error: "Failed to grant access" },
      { status: 500 }
    )
  }
}

// Reset password for a contact
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("clients", "manage_access")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: clientId } = await params

    // For CLIENT role, verify user is primary contact of this client
    if (session.user.isClientRole) {
      if (session.user.clientId !== clientId || !session.user.isPrimaryContact) {
        return NextResponse.json(
          { error: "Only primary contacts can reset passwords" },
          { status: 403 }
        )
      }
    }

    const { contactId } = await request.json()

    // Get contact
    const contact = await prisma.clientContact.findUnique({
      where: { id: contactId, clientId },
      include: {
        user: true
      }
    })

    if (!contact || !contact.email) {
      return NextResponse.json(
        { error: "Contact not found or has no email" },
        { status: 400 }
      )
    }

    if (!contact.userId || contact.accessRevokedAt) {
      return NextResponse.json(
        { error: "Contact does not have active access" },
        { status: 400 }
      )
    }

    // Generate new temporary password
    const temporaryPassword = Math.random().toString(36).slice(-8)
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10)

    // Update user password
    await prisma.user.update({
      where: { id: contact.userId },
      data: {
        password: hashedPassword,
        mustChangePassword: true,
      }
    })

    // Send password reset email
    try {
      await sendPasswordResetEmail(contact.email, contact.name, temporaryPassword)
    } catch (emailError) {
      console.error("Error sending password reset email:", emailError)
      // Don't fail the request if email fails
    }

    return NextResponse.json({
      message: "Password reset successfully",
      temporaryPassword // Return to show in UI
    })
  } catch (error) {
    console.error("Error resetting password:", error)
    return NextResponse.json(
      { error: "Failed to reset password" },
      { status: 500 }
    )
  }
}

// Revoke access from a contact
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("clients", "manage_access")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    if (!session || !session.user) {
      return NextResponse.json({ error: "Session not found" }, { status: 401 })
    }

    const { id: clientId } = await params

    // For CLIENT role, verify user is primary contact of this client
    if (session.user.isClientRole) {
      if (session.user.clientId !== clientId || !session.user.isPrimaryContact) {
        return NextResponse.json(
          { error: "Only primary contacts can manage access" },
          { status: 403 }
        )
      }
    }

    const { contactId } = await request.json()

    // Get contact
    const contact = await prisma.clientContact.findUnique({
      where: { id: contactId, clientId },
      include: {
        user: true
      }
    })

    if (!contact || !contact.userId) {
      return NextResponse.json(
        { error: "Contact not found or has no access" },
        { status: 400 }
      )
    }

    // Prevent users from revoking their own access
    if (contact.userId === session.user.id) {
      return NextResponse.json(
        { error: "Cannot revoke your own access" },
        { status: 400 }
      )
    }

    // For CLIENT users only: Cannot revoke primary contact's access
    // Admins/Superadmins/Supervisors have full control
    if (session.user.isClientRole && contact.isPrimary) {
      return NextResponse.json(
        { error: "Cannot revoke access from primary contact. Contact an administrator." },
        { status: 403 }
      )
    }

    // Soft revoke (set accessRevokedAt)
    await prisma.clientContact.update({
      where: { id: contactId },
      data: {
        accessRevokedAt: new Date(),
      }
    })

    // No email sent - user will see error message on next login attempt

    return NextResponse.json({ message: "Access revoked successfully" })
  } catch (error) {
    console.error("Error revoking access:", error)
    return NextResponse.json(
      { error: "Failed to revoke access" },
      { status: 500 }
    )
  }
}
