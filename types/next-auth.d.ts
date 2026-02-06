import { UserRole, ClientType } from "@prisma/client"
import type { PermissionsMap } from "@/lib/permissions/types"

declare module "next-auth" {
  interface User {
    /** @deprecated Use roleSlug instead */
    role: UserRole
    mustChangePassword?: boolean
    /** @deprecated Use permissions check instead */
    canDeletePublishedReports?: boolean
    // New dynamic permission fields
    permissions?: PermissionsMap
    roleSlug?: string
    roleName?: string
    roleLevel?: number
    isClientRole?: boolean
  }

  interface Session {
    user: {
      id: string
      email: string
      name: string
      /** @deprecated Use roleSlug instead */
      role: string
      mustChangePassword?: boolean
      /** @deprecated Use permissions check instead */
      canDeletePublishedReports?: boolean
      clientId?: string
      clientType?: ClientType
      isPrimaryContact?: boolean
      // New dynamic permission fields
      permissions: PermissionsMap
      roleSlug: string
      roleName: string
      roleLevel: number
      isClientRole: boolean
    }
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role: string
    id: string
    mustChangePassword?: boolean
    canDeletePublishedReports?: boolean
    clientId?: string
    clientType?: ClientType
    isPrimaryContact?: boolean
    // New dynamic permission fields
    permissions?: PermissionsMap
    roleSlug?: string
    roleName?: string
    roleLevel?: number
    isClientRole?: boolean
  }
}
