import { createHash, randomBytes } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { resolveUserRole, resolveUserPermissions } from "@/lib/permissions/resolve"
import type { PermissionsMap } from "@/lib/permissions/types"

/**
 * Personal API tokens.
 *
 * A token lets a bot call the API as a concrete user with
 * `Authorization: Bearer <token>`. Only the sha256 of the token is stored;
 * the plaintext is shown to the user exactly once, at creation time.
 *
 * When a request carries a valid token and no browser session, we build the
 * same session shape the NextAuth `jwt` + `session` callbacks in lib/auth.ts
 * produce, so `requirePermission`, `getPermissionScope` and `getClientFilter`
 * apply the owner's permissions and scopes unchanged.
 *
 * See docs/api-tokens.md.
 */

export const API_TOKEN_PREFIX = "terp_"
/** Characters of the token kept in clear (in DB and UI) to recognise it. */
const VISIBLE_PREFIX_LENGTH = API_TOKEN_PREFIX.length + 8
/** Max active (not revoked, not expired) tokens per user. */
export const MAX_ACTIVE_TOKENS_PER_USER = 10
/** lastUsedAt is written at most once per this window to avoid a write per request. */
const LAST_USED_WRITE_INTERVAL_MS = 60_000

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex")
}

export function generateApiToken(): { token: string; tokenHash: string; prefix: string } {
  const token = API_TOKEN_PREFIX + randomBytes(32).toString("base64url")
  return {
    token,
    tokenHash: hashApiToken(token),
    prefix: token.slice(0, VISIBLE_PREFIX_LENGTH),
  }
}

/** Returns the token from an `Authorization: Bearer <token>` header, or null. */
export function extractBearerToken(header: string | null | undefined): string | null {
  if (!header) return null
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header)
  return match ? match[1] : null
}

export type ApiTokenSession = {
  user: {
    id: string
    email: string
    name: string
    role: string
    mustChangePassword: boolean
    canDeletePublishedReports: boolean
    permissions: PermissionsMap
    roleSlug: string
    roleName: string
    roleLevel: number
    isClientRole: boolean
    clientId?: string
    clientType?: string
    isPrimaryContact?: boolean
  }
  expires: string
  /** Marks sessions that came from a bearer token instead of a browser cookie. */
  authMethod: "api_token"
  apiTokenId: string
}

/**
 * Validates a plaintext token and returns a session for its owner, or null
 * when the token is unknown, revoked, expired, or its owner can no longer
 * log in (soft-deleted user, revoked client access).
 */
export async function authenticateApiToken(token: string): Promise<ApiTokenSession | null> {
  if (!token.startsWith(API_TOKEN_PREFIX)) return null

  const apiToken = await prisma.apiToken.findUnique({
    where: { tokenHash: hashApiToken(token) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          roleId: true,
          mustChangePassword: true,
          canDeletePublishedReports: true,
          deletedAt: true,
        },
      },
    },
  })

  const now = new Date()
  if (!apiToken) return null
  if (apiToken.revokedAt) return null
  if (apiToken.expiresAt && apiToken.expiresAt <= now) return null

  const user = apiToken.user
  if (user.deletedAt) return null

  // Same role/permission resolution as the NextAuth jwt callback.
  let permissions: PermissionsMap = {}
  let roleLevel = 0
  let roleName = ""
  let roleSlug = ""
  let isClientRole = (user.role as string) === "CLIENT"

  if (user.roleId) {
    try {
      const [role, resolved] = await Promise.all([
        resolveUserRole(user.roleId),
        resolveUserPermissions(user.roleId),
      ])
      permissions = resolved
      roleLevel = role.level
      roleName = role.name
      roleSlug = role.slug
      isClientRole = role.isClientRole
    } catch (e) {
      console.error("Error loading permissions for API token user:", user.id, e)
    }
  }

  const sessionUser: ApiTokenSession["user"] = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    canDeletePublishedReports: user.canDeletePublishedReports,
    permissions,
    roleSlug,
    roleName,
    roleLevel,
    isClientRole,
  }

  if (isClientRole) {
    const clientContact = await prisma.clientContact.findUnique({
      where: { userId: user.id },
      include: { client: true },
    })
    // Mirrors the login check: revoked client access cannot authenticate.
    if (clientContact?.accessRevokedAt) return null
    if (clientContact) {
      sessionUser.clientId = clientContact.clientId
      sessionUser.clientType = clientContact.client.type
      sessionUser.isPrimaryContact = clientContact.isPrimary
    }
  }

  if (!apiToken.lastUsedAt || now.getTime() - apiToken.lastUsedAt.getTime() > LAST_USED_WRITE_INTERVAL_MS) {
    try {
      await prisma.apiToken.update({
        where: { id: apiToken.id },
        data: { lastUsedAt: now },
      })
    } catch (e) {
      // Never fail the request because of the usage timestamp.
      console.error("Error updating API token lastUsedAt:", apiToken.id, e)
    }
  }

  return {
    user: sessionUser,
    expires: (apiToken.expiresAt ?? new Date(now.getTime() + 60 * 60 * 1000)).toISOString(),
    authMethod: "api_token",
    apiTokenId: apiToken.id,
  }
}

/** Public, non-secret view of a token for listing in the UI / API. */
export const apiTokenPublicSelect = {
  id: true,
  name: true,
  prefix: true,
  lastUsedAt: true,
  expiresAt: true,
  revokedAt: true,
  createdAt: true,
} as const
