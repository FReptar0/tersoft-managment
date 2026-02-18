"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { LayoutDashboard, FolderKanban, FileText, Users, LogOut, Menu } from "lucide-react"
import { signOut } from "next-auth/react"
import { cn } from "@/lib/utils"
import { ThemeToggle } from "@/components/theme-toggle"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

export default function ClientPortalNav() {
  const { data: session } = useSession()
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const isActive = (path: string) => {
    return pathname?.startsWith(path)
  }

  const navLinks = (
    <>
      <Link
        href="/dashboard/client-portal/projects"
        aria-current={isActive("/dashboard/client-portal/projects") ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 text-sm transition-colors hover:text-primary",
          isActive("/dashboard/client-portal/projects") ? "text-primary font-medium" : "text-muted-foreground"
        )}
        onClick={() => setMobileMenuOpen(false)}
      >
        <FolderKanban className="h-4 w-4" />
        <span>Proyectos</span>
      </Link>

      <Link
        href="/dashboard/client-portal/reports"
        aria-current={isActive("/dashboard/client-portal/reports") ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 text-sm transition-colors hover:text-primary",
          isActive("/dashboard/client-portal/reports") ? "text-primary font-medium" : "text-muted-foreground"
        )}
        onClick={() => setMobileMenuOpen(false)}
      >
        <FileText className="h-4 w-4" />
        <span>Reportes</span>
      </Link>

      {session?.user?.isPrimaryContact && (
        <Link
          href="/dashboard/client-portal/manage-access"
          aria-current={isActive("/dashboard/client-portal/manage-access") ? "page" : undefined}
          className={cn(
            "flex items-center gap-2 text-sm transition-colors hover:text-primary",
            isActive("/dashboard/client-portal/manage-access") ? "text-primary font-medium" : "text-muted-foreground"
          )}
          onClick={() => setMobileMenuOpen(false)}
        >
          <Users className="h-4 w-4" />
          <span>Gestionar Acceso</span>
        </Link>
      )}
    </>
  )

  return (
    <nav className="border-b bg-background">
      <div className="container flex h-16 items-center justify-between">
        {/* Logo */}
        <Link href="/dashboard/client-portal" className="flex items-center gap-2 font-semibold">
          <LayoutDashboard className="h-5 w-5" />
          <span className="hidden sm:inline">Portal Cliente</span>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-6">
          {navLinks}
        </div>

        {/* Desktop Right Side */}
        <div className="hidden md:flex items-center gap-2 lg:gap-4">
          <span className="text-sm text-muted-foreground hidden lg:inline truncate max-w-[150px]">
            {session?.user?.name}
          </span>
          <ThemeToggle />
          <Button variant="ghost" size="sm" onClick={() => signOut({ callbackUrl: "/login" })}>
            <LogOut className="h-4 w-4 lg:mr-2" />
            <span className="hidden lg:inline">Cerrar Sesión</span>
          </Button>
        </div>

        {/* Mobile Menu Button and Controls */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Abrir menú de navegación">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[280px]">
              <SheetHeader className="mb-6">
                <SheetTitle>Menú</SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-4">
                {navLinks}
                <div className="border-t pt-4 mt-2">
                  <div className="text-sm text-muted-foreground mb-4 truncate">
                    {session?.user?.name}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      signOut({ callbackUrl: "/login" })
                    }}
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Cerrar Sesión
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  )
}
