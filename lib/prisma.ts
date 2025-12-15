import { PrismaClient } from '@prisma/client'
import { getDatabaseUrl, isDemoMode } from './demo-db'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Initialize Prisma with the correct database schema based on DEMO_MODE
export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  datasources: {
    db: {
      url: getDatabaseUrl()
    }
  }
})

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

// Helper to check if in demo mode
export { isDemoMode }
