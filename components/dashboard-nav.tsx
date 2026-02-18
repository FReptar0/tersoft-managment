"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Building2, FolderOpen, FileText, Users, LogOut, UserCircle, X, LayoutDashboard, Shield } from "lucide-react"
import { signOut } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { usePermissions } from "@/lib/hooks/use-permissions"

type NavItem = {
  name: string
  href: string
  icon: any
  permission?: { module: string; action: string }
}

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, permission: { module: "dashboard", action: "view" } },
  { name: "Clientes", href: "/dashboard/clients", icon: Building2, permission: { module: "clients", action: "view" } },
  { name: "Proyectos", href: "/dashboard/projects", icon: FolderOpen, permission: { module: "projects", action: "view" } },
  { name: "Reportes", href: "/dashboard/reports", icon: FileText, permission: { module: "reports", action: "view" } },
  { name: "Usuarios", href: "/dashboard/users", icon: Users, permission: { module: "users", action: "view" } },
  { name: "Roles", href: "/dashboard/roles", icon: Shield, permission: { module: "users", action: "change_role" } },
  { name: "Mi Perfil", href: "/dashboard/profile", icon: UserCircle },
]

export function DashboardNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const { can } = usePermissions()

  // Filter navigation items based on permissions
  const filteredNavigation = navigation.filter((item) => {
    if (!item.permission) return true
    return can(item.permission.module, item.permission.action)
  })

  return (
    <div className="flex h-full flex-col border-r bg-card">
      {/* Header with close button on mobile */}
      <div className="flex items-center justify-between p-6 border-b">
        <div>
          <h1 className="text-2xl font-bold text-primary">Nexwork</h1>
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
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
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
