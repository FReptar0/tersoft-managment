import { auth } from "@/lib/auth"

/**
 * @deprecated Use getClientFilter from lib/permissions/check instead.
 * Kept for backward compatibility during migration.
 */
export function getClientFilter(session: any) {
  if (session.user.isClientRole && session.user.clientId) {
    return { clientId: session.user.clientId }
  }
  // Otherwise no client filtering (for internal users)
  return {}
}
