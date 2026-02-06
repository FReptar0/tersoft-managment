import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, canManageUser } from "@/lib/permissions"
import bcrypt from "bcryptjs"
import { sendWelcomeEmail, generateTemporaryPassword } from "@/lib/email-service"
import { createUserSchema } from "@/lib/validations"

export async function GET() {
  try {
    const authResult = await requirePermission("users", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const currentUserLevel = session.user.roleLevel || 0

    // Filter users: only show non-client users with lower role level
    // Also exclude soft-deleted users
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        dynamicRole: {
          isClientRole: false,
          level: { lt: currentUserLevel },
        },
      },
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
            level: true,
          },
        },
        canDeletePublishedReports: true,
        createdAt: true,
        _count: {
          select: {
            monthlyReports: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    return NextResponse.json(users)
  } catch (error) {
    console.error("Error fetching users:", error)
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission("users", "create")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const body = await request.json()
    const { mustChangePassword = true, roleId: requestedRoleId } = body

    // Validate input with Zod
    const validation = createUserSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }

    const { name, email, role } = validation.data

    // Determine the target role
    let targetRole = null
    if (requestedRoleId) {
      // New system: roleId provided directly
      targetRole = await prisma.role.findUnique({ where: { id: requestedRoleId } })
    } else if (role) {
      // Legacy: map enum to role slug
      const slugMap: Record<string, string> = {
        SUPERADMIN: "superadmin",
        ADMIN: "admin",
        SUPERVISOR: "supervisor",
        CONSULTANT: "consultant",
        CLIENT: "client",
      }
      const slug = slugMap[role]
      if (slug) {
        targetRole = await prisma.role.findUnique({ where: { slug } })
      }
    }

    if (!targetRole) {
      return NextResponse.json(
        { error: "Invalid role specified" },
        { status: 400 }
      )
    }

    // Level check: can only create users with lower level roles
    const currentUserLevel = session.user.roleLevel || 0
    if (!canManageUser(currentUserLevel, targetRole.level)) {
      return NextResponse.json(
        { error: "You cannot create a user with a role at or above your level" },
        { status: 403 }
      )
    }

    // Check if email already exists (only among non-deleted users)
    const existingUser = await prisma.user.findFirst({
      where: {
        email,
        deletedAt: null,
      },
    })

    if (existingUser) {
      return NextResponse.json(
        { error: "A user with this email already exists" },
        { status: 409 }
      )
    }

    // Generate temporary password
    const temporaryPassword = generateTemporaryPassword()

    // Hash password
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10)

    // Create user with both legacy role and new roleId
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: role || "CONSULTANT",
        roleId: targetRole.id,
        mustChangePassword,
      },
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

    // Send welcome email with temporary password
    const emailResult = await sendWelcomeEmail({
      to: email,
      name,
      email,
      temporaryPassword,
      role: role || "CONSULTANT",
    })

    if (!emailResult.success) {
      console.error("Failed to send welcome email:", emailResult.error)
    }

    return NextResponse.json(
      {
        ...user,
        emailSent: emailResult.success,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("Error creating user:", error)
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    )
  }
}
