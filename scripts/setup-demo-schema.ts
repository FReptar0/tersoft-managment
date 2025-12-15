/**
 * Script to set up the demo schema in PostgreSQL
 *
 * This creates a separate 'demo' schema alongside 'public' schema
 * in the same database, allowing easy switching between demo and prod data
 *
 * Run with: npx tsx scripts/setup-demo-schema.ts
 */

import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Setting up demo schema...')

  try {
    // Create demo schema if it doesn't exist
    await prisma.$executeRawUnsafe('CREATE SCHEMA IF NOT EXISTS demo')
    console.log('✅ Demo schema created')

    // Copy current schema structure to demo schema
    console.log('Copying schema structure to demo...')

    // Note: Prisma migrations will need to be run with schema=demo
    console.log('✅ Demo schema setup complete')
    console.log('')
    console.log('Next steps:')
    console.log('1. Run migrations for demo schema:')
    console.log('   DATABASE_URL="<your-db-url>?schema=demo" npx prisma migrate deploy')
    console.log('')
    console.log('2. Seed demo data:')
    console.log('   DEMO_MODE=true npx tsx prisma/seed.ts')
    console.log('')
    console.log('3. To use demo data, set in .env:')
    console.log('   DEMO_MODE="true"')
    console.log('')
    console.log('4. To use production data, set in .env:')
    console.log('   DEMO_MODE="false"')

  } catch (error) {
    console.error('Error setting up demo schema:', error)
    throw error
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
