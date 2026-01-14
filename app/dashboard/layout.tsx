import { auth } from "@/lib/auth"
import { DashboardLayoutClient } from "@/components/dashboard-layout-client"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()

  // CLIENT users should not see the internal dashboard navigation
  // They will be redirected by middleware, but if they somehow get here, show their portal layout
  const showInternalNav = session?.user?.role !== "CLIENT"

  return <DashboardLayoutClient showInternalNav={showInternalNav}>{children}</DashboardLayoutClient>
}
