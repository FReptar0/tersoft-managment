import NextAuth from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { resolveUserRole, resolveUserPermissions } from "@/lib/permissions/resolve"

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  debug: process.env.NODE_ENV === "development",
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const user = await prisma.user.findFirst({
          where: {
            email: credentials.email as string,
            deletedAt: null, // Only allow login for non-deleted users
          },
          include: {
            dynamicRole: {
              select: { isClientRole: true }
            }
          }
        })

        if (!user) {
          return null
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password as string,
          user.password
        )

        if (!isPasswordValid) {
          return null
        }

        // Check if client role user has been revoked
        if (user.dynamicRole?.isClientRole) {
          const clientContact = await prisma.clientContact.findUnique({
            where: { userId: user.id },
            select: { accessRevokedAt: true }
          })

          if (clientContact?.accessRevokedAt) {
            throw new Error("Your access has been revoked. Please contact your account administrator.")
          }
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
          canDeletePublishedReports: user.canDeletePublishedReports
        }
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id  // Required for NextAuth v5
        token.role = user.role
        token.id = user.id
        token.mustChangePassword = user.mustChangePassword
        token.canDeletePublishedReports = user.canDeletePublishedReports

        // Load dynamic permissions from roleId
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { roleId: true, role: true }
        })

        if (dbUser?.roleId) {
          try {
            const [role, permissions] = await Promise.all([
              resolveUserRole(dbUser.roleId),
              resolveUserPermissions(dbUser.roleId),
            ])
            token.roleLevel = role.level
            token.roleName = role.name
            token.roleSlug = role.slug
            token.isClientRole = role.isClientRole
            token.permissions = permissions
          } catch (e) {
            console.error("Error loading permissions for user:", user.id, e)
            // Fallback: empty permissions
            token.permissions = {}
            token.roleLevel = 0
            token.roleName = ""
            token.roleSlug = ""
            token.isClientRole = dbUser.role === "CLIENT"
          }
        } else {
          // No roleId assigned: fallback to legacy role
          token.permissions = {}
          token.roleLevel = 0
          token.roleName = ""
          token.roleSlug = ""
          token.isClientRole = (user.role as string) === "CLIENT"
        }

        // For CLIENT role, fetch client info (use isClientRole from dynamic role)
        if (token.isClientRole) {
          const clientContact = await prisma.clientContact.findUnique({
            where: { userId: user.id },
            include: { client: true }
          })

          if (clientContact) {
            token.clientId = clientContact.clientId
            token.clientType = clientContact.client.type
            token.isPrimaryContact = clientContact.isPrimary
          }
        }
      }
      return token
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub  // Use token.sub as primary ID
        session.user.role = token.role as string
        session.user.mustChangePassword = token.mustChangePassword as boolean
        session.user.canDeletePublishedReports = token.canDeletePublishedReports as boolean

        // Dynamic permission fields
        session.user.permissions = (token.permissions as any) ?? {}
        session.user.roleSlug = (token.roleSlug as string) ?? ""
        session.user.roleName = (token.roleName as string) ?? ""
        session.user.roleLevel = (token.roleLevel as number) ?? 0
        session.user.isClientRole = (token.isClientRole as boolean) ?? false

        // Add client info to session for CLIENT role
        if (token.isClientRole) {
          session.user.clientId = token.clientId as string
          session.user.clientType = token.clientType as any
          session.user.isPrimaryContact = token.isPrimaryContact as boolean
        }
      }
      return session
    }
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt"
  },
})
