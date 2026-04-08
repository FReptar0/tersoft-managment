import { ClientType } from "@prisma/client"
import type { PermissionsMap } from "@/lib/permissions/types"

declare module "next-auth" {
  interface User {
    /** @deprecated Use roleSlug instead. Kept for backward compatibility during transition. */
    role?: string
    mustChangePassword?: boolean
    /** @deprecated Use permissions check instead. Kept for backward compatibility during transition. */
    canDeletePublishedReports?: boolean
    // Dynamic permission fields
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
      /** @deprecated Use roleSlug instead. Kept for backward compatibility during transition. */
      role?: string
      mustChangePassword?: boolean
      clientId?: string
      clientType?: ClientType
      isPrimaryContact?: boolean
      // Dynamic permission fields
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
    /** @deprecated Use roleSlug instead */
    role?: string
    id: string
    mustChangePassword?: boolean
    clientId?: string
    clientType?: ClientType
    isPrimaryContact?: boolean
    // Dynamic permission fields
    permissions?: PermissionsMap
    roleSlug?: string
    roleName?: string
    roleLevel?: number
    isClientRole?: boolean
  }
}
