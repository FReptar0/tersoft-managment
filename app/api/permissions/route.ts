import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import {
  MODULE_ACTIONS,
  MODULE_LABELS,
  ACTION_LABELS,
  PERMISSION_DESCRIPTIONS,
} from "@/lib/permissions/constants"

/**
 * GET /api/permissions
 * Lists all available permissions grouped by module.
 * Requires: users:view permission
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission("users", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    // Get all permissions from database
    const dbPermissions = await prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { action: "asc" }],
    })

    // Group by module with labels
    const grouped: Record<
      string,
      {
        module: string
        label: string
        actions: Array<{
          action: string
          label: string
          description: string
          permissionId: string
        }>
      }
    > = {}

    for (const perm of dbPermissions) {
      if (!grouped[perm.module]) {
        grouped[perm.module] = {
          module: perm.module,
          label: MODULE_LABELS[perm.module] || perm.module,
          actions: [],
        }
      }

      const key = `${perm.module}:${perm.action}`
      grouped[perm.module].actions.push({
        action: perm.action,
        label: ACTION_LABELS[perm.action] || perm.action,
        description: PERMISSION_DESCRIPTIONS[key] || perm.description || key,
        permissionId: perm.id,
      })
    }

    // Convert to array and sort by module order
    const moduleOrder = Object.keys(MODULE_ACTIONS)
    const result = Object.values(grouped).sort((a, b) => {
      const aIndex = moduleOrder.indexOf(a.module)
      const bIndex = moduleOrder.indexOf(b.module)
      return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex)
    })

    return NextResponse.json({
      modules: result,
      scopes: [
        { value: "ALL", label: "Todos", description: "Puede realizar esta acción en todos los elementos" },
        { value: "OWN", label: "Propios", description: "Solo puede realizar esta acción en sus propios elementos" },
        { value: "NONE", label: "Ninguno", description: "No tiene permiso para esta acción" },
      ],
    })
  } catch (error) {
    console.error("Error fetching permissions:", error)
    return NextResponse.json({ error: "Failed to fetch permissions" }, { status: 500 })
  }
}
