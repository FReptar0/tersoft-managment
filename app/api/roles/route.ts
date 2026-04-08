import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, canManageUser } from "@/lib/permissions"

/**
 * GET /api/roles
 * Lists all roles with user counts.
 * Requires: users:view permission
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission("users", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult
    const currentUserLevel = session.user.roleLevel || 0

    const roles = await prisma.role.findMany({
      orderBy: { level: "desc" },
      include: {
        _count: {
          select: { users: true },
        },
      },
    })

    // Filter to only show roles at or below the user's level (can see same level but not manage)
    // Plus show higher level roles as read-only info
    const rolesWithMeta = roles.map((role) => ({
      id: role.id,
      name: role.name,
      slug: role.slug,
      description: role.description,
      level: role.level,
      isSystemRole: role.isSystemRole,
      isClientRole: role.isClientRole,
      receivesWeeklySummary: role.receivesWeeklySummary,
      userCount: role._count.users,
      canManage: canManageUser(currentUserLevel, role.level),
      canAssign: canManageUser(currentUserLevel, role.level),
    }))

    return NextResponse.json(rolesWithMeta)
  } catch (error) {
    console.error("Error fetching roles:", error)
    return NextResponse.json({ error: "Failed to fetch roles" }, { status: 500 })
  }
}

/**
 * POST /api/roles
 * Creates a new custom role.
 * Requires: users:change_role permission
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission("users", "change_role")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult
    const currentUserLevel = session.user.roleLevel || 0

    const body = await request.json()
    const { name, slug, description, level, isClientRole, receivesWeeklySummary } = body

    // Validation
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json({ error: "Name is required (min 2 characters)" }, { status: 400 })
    }

    if (!slug || typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug)) {
      return NextResponse.json(
        { error: "Slug is required and must contain only lowercase letters, numbers, and hyphens" },
        { status: 400 }
      )
    }

    if (typeof level !== "number" || level < 0 || level > 100) {
      return NextResponse.json({ error: "Level must be a number between 0 and 100" }, { status: 400 })
    }

    // Cannot create a role at or above your own level
    if (!canManageUser(currentUserLevel, level)) {
      return NextResponse.json(
        { error: "Cannot create a role at or above your own level" },
        { status: 403 }
      )
    }

    // Check for duplicate name or slug
    const existing = await prisma.role.findFirst({
      where: {
        OR: [{ name: name.trim() }, { slug: slug.toLowerCase() }],
      },
    })

    if (existing) {
      return NextResponse.json(
        { error: "A role with this name or slug already exists" },
        { status: 409 }
      )
    }

    const role = await prisma.role.create({
      data: {
        name: name.trim(),
        slug: slug.toLowerCase(),
        description: description?.trim() || null,
        level,
        isSystemRole: false, // Custom roles are never system roles
        isClientRole: isClientRole || false,
        receivesWeeklySummary: receivesWeeklySummary || false,
      },
    })

    return NextResponse.json(role, { status: 201 })
  } catch (error) {
    console.error("Error creating role:", error)
    return NextResponse.json({ error: "Failed to create role" }, { status: 500 })
  }
}
