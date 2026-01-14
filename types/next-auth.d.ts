import { UserRole, ClientType } from "@prisma/client"

declare module "next-auth" {
  interface User {
    role: UserRole
    mustChangePassword?: boolean
    canDeletePublishedReports?: boolean
  }

  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: string
      mustChangePassword?: boolean
      canDeletePublishedReports?: boolean
      clientId?: string
      clientType?: ClientType
      isPrimaryContact?: boolean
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
  }
}
