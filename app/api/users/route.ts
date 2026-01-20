import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import bcrypt from "bcryptjs"
import { sendWelcomeEmail, generateTemporaryPassword } from "@/lib/email-service"
import { UserRole } from "@prisma/client"
import { createUserSchema } from "@/lib/validations"

export async function GET() {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only SUPERADMIN, ADMIN and SUPERVISOR can view users
    if (session.user.role !== "SUPERADMIN" && session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    // Build where clause based on role
    // SUPERADMIN can see all internal users (ADMIN, SUPERVISOR, CONSULTANT) - not CLIENT
    // ADMIN can see SUPERVISOR and CONSULTANT - not SUPERADMIN or CLIENT
    // SUPERVISOR can only see CONSULTANT users - not CLIENT
    // Filter out soft-deleted users and CLIENT role (managed separately via clients page)
    const whereClause = session.user.role === "SUPERADMIN"
      ? { deletedAt: null, role: { notIn: [UserRole.CLIENT] } } // SUPERADMIN sees all except CLIENT
      : session.user.role === "ADMIN"
      ? { role: { notIn: [UserRole.SUPERADMIN, UserRole.CLIENT] }, deletedAt: null } // ADMIN sees all except SUPERADMIN and CLIENT
      : { role: UserRole.CONSULTANT, deletedAt: null } // SUPERVISOR only sees CONSULTANT (not CLIENT)

    const users = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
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
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only SUPERADMIN, ADMIN and SUPERVISOR can create users
    if (session.user.role !== "SUPERADMIN" && session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can create users" },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { mustChangePassword = true } = body

    // Validate input with Zod
    const validation = createUserSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }

    const { name, email, role } = validation.data

    // Role-based creation permissions
    // SUPERADMIN can create any role including ADMIN
    // ADMIN can create SUPERVISOR and CONSULTANT (not ADMIN or SUPERADMIN)
    // SUPERVISOR can only create CONSULTANT
    if (session.user.role === "SUPERVISOR") {
      if (role !== "CONSULTANT") {
        return NextResponse.json(
          { error: "Supervisors can only create consultant users" },
          { status: 403 }
        )
      }
    } else if (session.user.role === "ADMIN") {
      if (role !== "SUPERVISOR" && role !== "CONSULTANT") {
        return NextResponse.json(
          { error: "Invalid role. Admins can only create supervisors and consultants" },
          { status: 403 }
        )
      }
    }
    // SUPERADMIN can create any role, no restrictions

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

    // Create user with mustChangePassword flag
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role,
        mustChangePassword,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    })

    // Send welcome email with temporary password
    const emailResult = await sendWelcomeEmail({
      to: email,
      name,
      email,
      temporaryPassword,
      role,
    })

    if (!emailResult.success) {
      console.error("Failed to send welcome email:", emailResult.error)
      // Don't fail user creation if email fails, but log it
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
