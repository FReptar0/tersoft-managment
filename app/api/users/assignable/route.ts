import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"

/**
 * GET /api/users/assignable
 *
 * Returns all users for task assignment purposes.
 * Used by task assignment dropdowns.
 */
export async function GET() {
  try {
    const authResult = await requirePermission("tasks", "create")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    // Fetch all non-deleted internal users with minimal information
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          { dynamicRole: { isClientRole: false } },
          { dynamicRole: null, role: { not: "CLIENT" } },
        ],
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
