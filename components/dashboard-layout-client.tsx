"use client"

import { useEffect, useState } from "react"
import { DashboardNav } from "@/components/dashboard-nav"
import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function DashboardLayoutClient({
  children,
  showInternalNav,
}: {
  children: React.ReactNode
  showInternalNav: boolean
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    if (!mobileMenuOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false)
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [mobileMenuOpen])

  // If not showing internal nav, just render children in a simple container
  if (!showInternalNav) {
    return (
      <div className="min-h-screen bg-background">
        <main className="container mx-auto p-4 md:p-6">
          {children}
        </main>
      </div>
    )
  }

  // Show full dashboard layout with navigation
  return (
    <div className="flex h-screen">
      {/* Skip to main content */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-background focus:text-foreground focus:rounded focus:border focus:border-border focus:shadow"
      >
        Ir al contenido principal
      </a>
      {/* Mobile Menu Button - Only visible on small screens when menu is closed */}
      {!mobileMenuOpen && (
        <Button
          variant="outline"
          size="icon"
          onClick={() => setMobileMenuOpen(true)}
          className="fixed top-4 left-4 z-50 md:hidden"
          aria-label="Abrir menú de navegación"
          aria-expanded={false}
          aria-controls="mobile-sidebar"
        >
          <Menu className="h-6 w-6" />
        </Button>
      )}

      {/* Sidebar - Hidden on mobile, visible on desktop */}
      <aside
        id="mobile-sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-200 ease-in-out md:relative md:translate-x-0",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <DashboardNav onNavigate={() => setMobileMenuOpen(false)} />
      </aside>

      {/* Overlay - Only visible on mobile when menu open */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Main Content - Adjust padding for mobile */}
      <main
        id="main-content"
        className="flex-1 overflow-y-auto bg-background"
        {...(mobileMenuOpen ? { inert: true } : {})}
      >
        <div className="container mx-auto p-4 md:p-6 pt-16 md:pt-6">
          {children}
        </div>
      </main>
    </div>
  )
}
