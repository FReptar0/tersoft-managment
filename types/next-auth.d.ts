import { UserRole } from "@prisma/client"

declare module "next-auth" {
  interface User {
    role: UserRole
    mustChangePassword?: boolean
  }

  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: string
      mustChangePassword?: boolean
    }
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role: string
    id: string
    mustChangePassword?: boolean
  }
}
