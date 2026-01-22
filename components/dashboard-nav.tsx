"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Building2, FolderOpen, FileText, Users, LogOut, UserCircle, X, LayoutDashboard } from "lucide-react"
import { signOut, useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Clientes", href: "/dashboard/clients", icon: Building2, roles: ["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Proyectos", href: "/dashboard/projects", icon: FolderOpen, roles: ["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Reportes", href: "/dashboard/reports", icon: FileText, roles: ["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"] },
  { name: "Usuarios", href: "/dashboard/users", icon: Users, roles: ["SUPERADMIN", "ADMIN", "SUPERVISOR"] },
  { name: "Mi Perfil", href: "/dashboard/profile", icon: UserCircle, roles: ["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"] },
]

export function DashboardNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const { data: session } = useSession()

  // Filter navigation items based on user role
  const filteredNavigation = navigation.filter((item) =>
    item.roles.includes(session?.user?.role || "")
  )

  return (
    <div className="flex h-full flex-col border-r bg-card">
      {/* Header with close button on mobile */}
      <div className="flex items-center justify-between p-6 border-b">
        <div>
          <h1 className="text-2xl font-bold text-blue-600 dark:text-blue-400">Nexwork</h1>
          <p className="text-sm text-muted-foreground">Project Management</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onNavigate}
          className="md:hidden"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {filteredNavigation.map((item) => {
          // Dashboard should only be active when exactly on /dashboard
          // Other pages should be active when path starts with their href
          const isActive = item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname?.startsWith(item.href)
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-blue-600 text-white dark:bg-blue-500"
                  : "text-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.name}
            </Link>
          )
        })}
      </nav>
      <div className="p-4 border-t space-y-2">
        <div className="flex items-center justify-between px-3 pb-2">
          <span className="text-sm font-medium text-muted-foreground">Tema</span>
          <ThemeToggle />
        </div>
        <Button
          variant="ghost"
          className="w-full justify-start hover:cursor-pointer"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut className="mr-3 h-5 w-5" />
          Cerrar Sesión
        </Button>
      </div>
    </div>
  )
}
