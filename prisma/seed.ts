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

  // Create demo reports from different years
  const currentYear = new Date().getFullYear()
  const reports = []

  // 2023 Reports
  for (let month = 1; month <= 12; month++) {
    const report = await prisma.monthlyReport.create({
      data: {
        clientId: companyClient.id,
        projectId: companyProject.id,
        consultantId: consultant.id,
        month: month,
        year: 2023,
        period: `${month.toString().padStart(2, '0')}/2023`,
        status: 'PUBLISHED',
        supportTypes: ['EN_SITIO', 'REMOTO'],
        totalHours: Math.floor(Math.random() * 80) + 40, // 40-120 hours
        observations: `Reporte mensual completado. Actividades realizadas según calendario.`,
        publishedAt: new Date(2023, month - 1, 28),
        activities: {
          create: Array.from({ length: Math.floor(Math.random() * 15) + 10 }, (_, i) => ({
            day: i + 1,
            description: `Actividad ${i + 1} - Soporte técnico y consultoría`,
            contactName: 'Jorge Morán',
            hours: Math.random() * 4 + 2, // 2-6 hours
            status: 'COMPLETADO'
          }))
        }
      }
    })
    reports.push(report)
  }

  // 2024 Reports
  for (let month = 1; month <= 12; month++) {
    const report = await prisma.monthlyReport.create({
      data: {
        clientId: companyClient.id,
        projectId: companyProject.id,
        consultantId: consultant.id,
        month: month,
        year: 2024,
        period: `${month.toString().padStart(2, '0')}/2024`,
        status: month <= 11 ? 'PUBLISHED' : 'DRAFT',
        supportTypes: ['REMOTO', 'TEL_EMAIL'],
        totalHours: Math.floor(Math.random() * 70) + 50,
        observations: month <= 11 ? `Reporte ${month}/2024 completado exitosamente.` : null,
        publishedAt: month <= 11 ? new Date(2024, month - 1, 25) : null,
        activities: {
          create: Array.from({ length: Math.floor(Math.random() * 20) + 12 }, (_, i) => ({
            day: i + 1,
            description: `Tarea ${i + 1} - Implementación y seguimiento`,
            contactName: 'Jorge Morán',
            hours: Math.random() * 5 + 1.5,
            status: month <= 11 ? 'COMPLETADO' : (i < 10 ? 'COMPLETADO' : 'EN_PROCESO')
          }))
        }
      }
    })
    reports.push(report)
  }

  // Current year (2025) - First months
  for (let month = 1; month <= Math.min(currentYear === 2025 ? 12 : 0, 12); month++) {
    const isCurrentMonth = month === new Date().getMonth() + 1
    const report = await prisma.monthlyReport.create({
      data: {
        clientId: companyClient.id,
        projectId: companyProject.id,
        consultantId: consultant.id,
        month: month,
        year: 2025,
        period: `${month.toString().padStart(2, '0')}/2025`,
        status: isCurrentMonth ? 'DRAFT' : 'PUBLISHED',
        supportTypes: ['EN_SITIO', 'REMOTO', 'TEL_EMAIL'],
        totalHours: isCurrentMonth ? Math.floor(Math.random() * 30) + 20 : Math.floor(Math.random() * 80) + 60,
        observations: !isCurrentMonth ? `Actividades completadas para ${month}/2025.` : null,
        publishedAt: !isCurrentMonth ? new Date(2025, month - 1, 28) : null,
        activities: {
          create: Array.from({ length: isCurrentMonth ? Math.floor(Math.random() * 10) + 5 : Math.floor(Math.random() * 18) + 10 }, (_, i) => ({
            day: i + 1,
            description: `Actividad ${i + 1} - Soporte y desarrollo`,
            contactName: 'Jorge Morán',
            hours: Math.random() * 4 + 2,
            status: isCurrentMonth && i > 8 ? 'EN_PROCESO' : 'COMPLETADO'
          }))
        }
      }
    })
    reports.push(report)
  }

  // Individual client reports - fewer reports
  for (let year = 2024; year <= 2025; year++) {
    const maxMonth = year === 2025 ? Math.min(new Date().getMonth() + 1, 12) : 12
    for (let month = 1; month <= maxMonth; month += 2) { // Every 2 months
      const report = await prisma.monthlyReport.create({
        data: {
          clientId: individualClient.id,
          projectId: individualProject.id,
          consultantId: supervisor.id,
          month: month,
          year: year,
          period: `${month.toString().padStart(2, '0')}/${year}`,
          status: year === 2025 && month === maxMonth ? 'DRAFT' : 'PUBLISHED',
          supportTypes: ['TEL_EMAIL', 'REMOTO'],
          totalHours: Math.floor(Math.random() * 25) + 15,
          observations: year === 2025 && month === maxMonth ? null : `Asesoría fiscal completada.`,
          publishedAt: year === 2025 && month === maxMonth ? null : new Date(year, month - 1, 20),
          activities: {
            create: Array.from({ length: Math.floor(Math.random() * 8) + 5 }, (_, i) => ({
              day: (i * 2) + 1,
              description: `Consulta fiscal ${i + 1}`,
              contactName: 'María González',
              hours: Math.random() * 3 + 1,
              status: year === 2025 && month === maxMonth && i > 5 ? 'EN_PROCESO' : 'COMPLETADO'
            }))
          }
        }
      })
      reports.push(report)
    }
  }

  console.log(`✅ Created ${reports.length} demo reports across multiple years`)

  console.log('\n✅ Database seeded successfully!')
  console.log('\nDefault credentials:')
  console.log('SUPERADMIN: admin@tersoft.mx / admin123 (ONLY ONE IN SYSTEM)')
  console.log('Supervisor: supervisor@tersoft.mx / supervisor123')
  console.log('Consultant: fernando@tersoft.mx / consultant123')
  console.log(`\n📊 Demo Data:`)
  console.log(`- ${reports.filter(r => r.year === 2023).length} reports from 2023`)
  console.log(`- ${reports.filter(r => r.year === 2024).length} reports from 2024`)
  console.log(`- ${reports.filter(r => r.year === 2025).length} reports from 2025`)
  console.log(`- Total: ${reports.length} reports with activities`)
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
