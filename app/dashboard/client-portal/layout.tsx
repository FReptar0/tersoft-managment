import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import ClientPortalNav from "@/components/client-portal/nav"

export default async function ClientPortalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()

  if (!session || session.user.role !== "CLIENT") {
    redirect("/login")
  }

  return (
    <div className="min-h-screen bg-background">
      <ClientPortalNav />
      <main className="container py-6">
        {children}
      </main>
    </div>
  )
}
