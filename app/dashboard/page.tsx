import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Building2, FolderOpen, FileText, Users } from "lucide-react"

export default async function DashboardPage() {
  const session = await auth()

  if (!session) {
    redirect("/login")
  }

  const stats = [
    { name: "Total Clientes", value: "1", icon: Building2, color: "text-blue-600 dark:text-blue-400" },
    { name: "Proyectos Activos", value: "1", icon: FolderOpen, color: "text-green-600 dark:text-green-400" },
    { name: "Reportes Mensuales", value: "0", icon: FileText, color: "text-purple-600 dark:text-purple-400" },
    { name: "Consultores", value: "2", icon: Users, color: "text-orange-600 dark:text-orange-400" },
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
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            • Crear un nuevo reporte mensual<br />
            • Agregar un nuevo cliente<br />
            • Ver actividades recientes<br />
            • Administrar proyectos
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
