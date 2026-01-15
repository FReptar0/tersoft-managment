import { auth } from "@/lib/auth"
import { UserRole } from "@prisma/client"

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

export function getClientFilter(session: any) {
  // If user is CLIENT role, filter by their clientId
  if (session.user.role === "CLIENT" && session.user.clientId) {
    return { clientId: session.user.clientId }
  }
  // Otherwise no client filtering (for internal users)
  return {}
}
