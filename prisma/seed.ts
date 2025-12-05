import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Starting database seed...')

  // Ensure only ONE SUPERADMIN exists in the system
  const existingSuperadmin = await prisma.user.findFirst({
    where: {
      role: 'SUPERADMIN',
      deletedAt: null,
    }
  })

  if (existingSuperadmin) {
    console.log(`SUPERADMIN already exists: ${existingSuperadmin.email}`)
    console.log('✅ System has exactly one SUPERADMIN')
  } else {
    // Check if admin@tersoft.mx exists and upgrade to SUPERADMIN
    const existingAdmin = await prisma.user.findFirst({
      where: {
        email: 'admin@tersoft.mx',
        deletedAt: null,
      }
    })

    if (existingAdmin) {
      await prisma.user.update({
        where: { id: existingAdmin.id },
        data: {
          role: 'SUPERADMIN',
          canDeletePublishedReports: true // SUPERADMIN always has this permission
        }
      })
      console.log('✅ Upgraded admin@tersoft.mx to SUPERADMIN role')
    } else {
      // Create the ONE SUPERADMIN user
      const superadminPassword = await bcrypt.hash('admin123', 10)

      const superadmin = await prisma.user.create({
        data: {
          name: 'Super Administrator',
          email: 'admin@tersoft.mx',
          password: superadminPassword,
          role: 'SUPERADMIN',
          mustChangePassword: false,
          canDeletePublishedReports: true
        }
      })

      console.log('✅ Created SUPERADMIN user:', superadmin.email)
    }
  }

  // Create a sample consultant user
  const consultantPassword = await bcrypt.hash('consultant123', 10)

  const consultant = await prisma.user.create({
    data: {
      name: 'Fernando Rodríguez M.',
      email: 'fernando@tersoft.mx',
      password: consultantPassword,
      role: 'CONSULTANT',
      mustChangePassword: false
    }
  })

  console.log('Created consultant user:', consultant.email)

  // Create a sample supervisor user
  const supervisorPassword = await bcrypt.hash('supervisor123', 10)

  const supervisor = await prisma.user.create({
    data: {
      name: 'María García',
      email: 'supervisor@tersoft.mx',
      password: supervisorPassword,
      role: 'SUPERVISOR',
      mustChangePassword: false
    }
  })

  console.log('Created supervisor user:', supervisor.email)

  // Create a sample COMPANY client
  const companyClient = await prisma.client.create({
    data: {
      name: 'Capstone Gold',
      type: 'COMPANY',
      contacts: {
        create: {
          name: 'Jorge Morán',
          email: 'jorge.moran@capstonegold.com',
          phone: '+52 55 1234 5678',
          isPrimary: true
        }
      }
    },
    include: {
      contacts: true
    }
  })

  console.log('Created sample company client:', companyClient.name)
  console.log('Created company contact:', companyClient.contacts[0].name)

  // Create a sample INDIVIDUAL client (with contact auto-created)
  const individualClient = await prisma.client.create({
    data: {
      name: 'María González',
      type: 'INDIVIDUAL',
      contacts: {
        create: {
          name: 'María González',
          email: 'maria.gonzalez@email.com',
          phone: '+52 55 9876 5432',
          isPrimary: true
        }
      }
    },
    include: {
      contacts: true
    }
  })

  console.log('Created sample individual client:', individualClient.name)

  // Create a sample project for company client
  const companyProject = await prisma.project.create({
    data: {
      clientId: companyClient.id,
      name: 'Consultoría',
      description: 'Servicios de consultoría general'
    }
  })

  console.log('Created sample project for company:', companyProject.name)

  // Create a sample project for individual client
  const individualProject = await prisma.project.create({
    data: {
      clientId: individualClient.id,
      name: 'Asesoría Fiscal',
      description: 'Servicios de asesoría fiscal personalizada'
    }
  })

  console.log('Created sample project for individual:', individualProject.name)

  console.log('\n✅ Database seeded successfully!')
  console.log('\nDefault credentials:')
  console.log('SUPERADMIN: admin@tersoft.mx / admin123 (ONLY ONE IN SYSTEM)')
  console.log('Supervisor: supervisor@tersoft.mx / supervisor123')
  console.log('Consultant: fernando@tersoft.mx / consultant123')
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
