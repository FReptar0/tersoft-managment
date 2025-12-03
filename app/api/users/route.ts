import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import bcrypt from "bcryptjs"
import { sendWelcomeEmail, generateTemporaryPassword } from "@/lib/email-service"
import { UserRole } from "@prisma/client"

export async function GET() {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only ADMIN and SUPERVISOR can view users
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    // Build where clause based on role
    // ADMIN can see all users, SUPERVISOR cannot see ADMIN users
    // Filter out soft-deleted users
    const whereClause = session.user.role === "ADMIN"
      ? { deletedAt: null } // Admins see all non-deleted users
      : { role: { not: UserRole.ADMIN }, deletedAt: null } // Supervisors don't see admins or deleted users

    const users = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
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

    // Only ADMIN and SUPERVISOR can create users
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can create users" },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { name, email, role, mustChangePassword = true } = body

    // Validate required fields
    if (!name || !email || !role) {
      return NextResponse.json(
        { error: "Name, email, and role are required" },
        { status: 400 }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Invalid email format" },
        { status: 400 }
      )
    }

    // Role-based creation permissions
    // ADMIN can create SUPERVISOR and CONSULTANT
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
          { error: "Invalid role. Admins can create supervisors and consultants" },
          { status: 400 }
        )
      }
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
