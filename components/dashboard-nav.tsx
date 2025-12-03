"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Building2, FolderOpen, FileText, Users, LogOut, UserCircle } from "lucide-react"
import { signOut, useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"

const navigation = [
  { name: "Clientes", href: "/dashboard/clients", icon: Building2, roles: ["ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Proyectos", href: "/dashboard/projects", icon: FolderOpen, roles: ["ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Reportes", href: "/dashboard/reports", icon: FileText, roles: ["ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Usuarios", href: "/dashboard/users", icon: Users, roles: ["ADMIN", "SUPERVISOR"] },
  { name: "Mi Perfil", href: "/dashboard/profile", icon: UserCircle, roles: ["ADMIN", "SUPERVISOR", "CONSULTANT"] },
]

export function DashboardNav() {
  const pathname = usePathname()
  const { data: session } = useSession()

  // Filter navigation items based on user role
  const filteredNavigation = navigation.filter((item) =>
    item.roles.includes(session?.user?.role || "")
  )

  return (
    <div className="flex h-full flex-col border-r bg-gray-50">
      <div className="p-6">
        <h1 className="text-2xl font-bold text-blue-600">TERP</h1>
        <p className="text-sm text-gray-600">Gestión de Actividades</p>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {filteredNavigation.map((item) => {
          const isActive = pathname?.startsWith(item.href)
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-blue-600 text-white"
                  : "text-gray-700 hover:bg-gray-200"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.name}
            </Link>
          )
        })}
      </nav>
      <div className="p-4 border-t">
        <Button
          variant="ghost"
          className="w-full justify-start text-gray-700 hover:cursor-pointer"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut className="mr-3 h-5 w-5" />
          Cerrar Sesión
        </Button>
      </div>
    </div>
  )
}
