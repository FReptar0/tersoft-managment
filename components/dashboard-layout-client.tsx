"use client"

import { useState } from "react"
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
      <main className="flex-1 overflow-y-auto bg-background">
        <div className="container mx-auto p-4 md:p-6 pt-16 md:pt-6">
          {children}
        </div>
      </main>
    </div>
  )
}
