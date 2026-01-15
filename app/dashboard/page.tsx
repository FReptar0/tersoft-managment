import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Building2, FolderOpen, FileText, Users, Plus } from "lucide-react"
import { prisma } from "@/lib/prisma"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default async function DashboardPage() {
  const session = await auth()

  if (!session) {
    redirect("/login")
  }

  // Redirect CLIENT users to their portal
  if (session.user.role === "CLIENT") {
    redirect("/dashboard/client-portal")
  }

  // Fetch real statistics from database
  const [clientsCount, projectsCount, reportsCount, consultantsCount] = await Promise.all([
    prisma.client.count({ where: { deletedAt: null } }),
    prisma.project.count({ where: { deletedAt: null } }),
    prisma.monthlyReport.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { role: "CONSULTANT", deletedAt: null } }),
  ])

  const stats = [
    { name: "Total Clientes", value: clientsCount.toString(), icon: Building2, color: "text-blue-600 dark:text-blue-400" },
    { name: "Proyectos Activos", value: projectsCount.toString(), icon: FolderOpen, color: "text-green-600 dark:text-green-400" },
    { name: "Reportes Mensuales", value: reportsCount.toString(), icon: FileText, color: "text-purple-600 dark:text-purple-400" },
    { name: "Consultores", value: consultantsCount.toString(), icon: Users, color: "text-orange-600 dark:text-orange-400" },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Panel de Control</h1>
        <p className="text-muted-foreground mt-2">
          Bienvenido de nuevo, {session.user.name}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.name}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.name}
              </CardTitle>
              <stat.icon className={`h-5 w-5 ${stat.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Acciones Rápidas</CardTitle>
          <CardDescription>Comienza con las tareas más comunes</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" className="justify-start h-auto py-3" asChild>
            <Link href="/dashboard/reports/new">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                <div className="text-left">
                  <div className="font-medium">Crear Reporte</div>
                  <div className="text-xs text-muted-foreground">Nuevo reporte mensual</div>
                </div>
              </div>
            </Link>
          </Button>
          <Button variant="outline" className="justify-start h-auto py-3" asChild>
            <Link href="/dashboard/clients">
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <div className="text-left">
                  <div className="font-medium">Agregar Cliente</div>
                  <div className="text-xs text-muted-foreground">Nuevo cliente</div>
                </div>
              </div>
            </Link>
          </Button>
          <Button variant="outline" className="justify-start h-auto py-3" asChild>
            <Link href="/dashboard/reports">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-green-600 dark:text-green-400" />
                <div className="text-left">
                  <div className="font-medium">Ver Reportes</div>
                  <div className="text-xs text-muted-foreground">Reportes recientes</div>
                </div>
              </div>
            </Link>
          </Button>
          <Button variant="outline" className="justify-start h-auto py-3" asChild>
            <Link href="/dashboard/projects">
              <div className="flex items-center gap-3">
                <FolderOpen className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                <div className="text-left">
                  <div className="font-medium">Proyectos</div>
                  <div className="text-xs text-muted-foreground">Administrar proyectos</div>
                </div>
              </div>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
