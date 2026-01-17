import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

/**
 * GET /api/users/assignable
 *
 * Returns all users for task assignment purposes.
 * This endpoint returns ALL users (including ADMIN/SUPERADMIN) but with minimal
 * information (id, name, email only) to avoid leaking sensitive role/permission data.
 *
 * Used by task assignment dropdowns.
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only SUPERADMIN, ADMIN and SUPERVISOR can assign tasks
    if (
      session.user.role !== "SUPERADMIN" &&
      session.user.role !== "ADMIN" &&
      session.user.role !== "SUPERVISOR"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    // Fetch all non-deleted users with minimal information
    // Exclude CLIENT role users (they are client portal users, not consultants)
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        role: {
          not: "CLIENT", // Exclude client portal users from consultant assignment
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
      orderBy: {
        name: "asc",
      },
    })

    return NextResponse.json(users)
  } catch (error) {
    console.error("Error fetching assignable users:", error)
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    )
  }
}
