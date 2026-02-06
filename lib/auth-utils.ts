import { auth } from "@/lib/auth"
import { UserRole } from "@prisma/client"

/**
 * @deprecated Use requirePermission or requireAuth from lib/permissions/check instead.
 * Kept for backward compatibility during migration.
 */
export async function requireAuth(allowedRoles?: UserRole[]) {
  const session = await auth()
  if (!session) {
    return { authorized: false, error: "Unauthorized", status: 401 }
  }

  if (allowedRoles && !allowedRoles.includes(session.user.role as UserRole)) {
    return { authorized: false, error: "Forbidden", status: 403 }
  }

  return { authorized: true, session }
}

/**
 * @deprecated Use getClientFilter from lib/permissions/check instead.
 * Kept for backward compatibility during migration.
 */
export function getClientFilter(session: any) {
  // Use new isClientRole if available, fallback to old role check
  if (
    (session.user.isClientRole || session.user.role === "CLIENT") &&
    session.user.clientId
  ) {
    return { clientId: session.user.clientId }
  }
  // Otherwise no client filtering (for internal users)
  return {}
}
