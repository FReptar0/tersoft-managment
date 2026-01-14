"use client"

import { useSession } from "next-auth/react"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { UserCheck, UserX, Shield } from "lucide-react"

interface Contact {
  id: string
  name: string
  email: string | null
  phone: string | null
  isPrimary: boolean
  userId: string | null
  accessGrantedAt: string | null
  accessRevokedAt: string | null
}

export default function ManageAccessPage() {
  const { data: session } = useSession()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  useEffect(() => {
    if (session?.user?.clientId) {
      fetchContacts()
    }
  }, [session])

  const fetchContacts = async () => {
    try {
      const response = await fetch(`/api/clients/${session?.user?.clientId}/contacts`)
      if (response.ok) {
        const data = await response.json()
        setContacts(data)
      }
    } catch (error) {
      console.error("Error fetching contacts:", error)
      alert("Failed to load contacts")
    } finally {
      setLoading(false)
    }
  }

  const grantAccess = async (contactId: string) => {
    setActionLoading(contactId)
    try {
      const response = await fetch(`/api/clients/${session?.user?.clientId}/contacts/manage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId })
      })

      if (response.ok) {
        const data = await response.json()
        alert(`Access granted! Temporary password: ${data.temporaryPassword}\n\nThis will also be sent via email.`)
        await fetchContacts()
      } else {
        const error = await response.json()
        alert(error.error || "Failed to grant access")
      }
    } catch (error) {
      alert("An unexpected error occurred")
    } finally {
      setActionLoading(null)
    }
  }

  const revokeAccess = async (contactId: string) => {
    if (!confirm("Are you sure you want to revoke access for this contact? They will no longer be able to log in.")) {
      return
    }

    setActionLoading(contactId)
    try {
      const response = await fetch(`/api/clients/${session?.user?.clientId}/contacts/manage`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId })
      })

      if (response.ok) {
        alert("Contact access has been revoked successfully")
        await fetchContacts()
      } else {
        const error = await response.json()
        alert(error.error || "Failed to revoke access")
      }
    } catch (error) {
      alert("An unexpected error occurred")
    } finally {
      setActionLoading(null)
    }
  }

  if (!session?.user?.isPrimaryContact) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Shield className="h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-muted-foreground">Only primary contacts can access this page</p>
      </div>
    )
  }

  if (loading) {
    return <div className="flex items-center justify-center min-h-[400px]">Loading...</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Manage Contact Access</h1>
        <p className="text-muted-foreground mt-1">
          Grant or revoke portal access for your company contacts
        </p>
      </div>

      <div className="grid gap-4">
        {contacts.map(contact => (
          <Card key={contact.id}>
            <CardContent className="flex items-center justify-between p-6">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-semibold">{contact.name}</h3>
                  {contact.isPrimary && (
                    <Badge variant="default">Primary Contact</Badge>
                  )}
                </div>
                <div className="text-sm text-muted-foreground">
                  {contact.email && <p>{contact.email}</p>}
                  {contact.phone && <p>{contact.phone}</p>}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {contact.userId ? (
                  <>
                    {contact.accessRevokedAt ? (
                      <Badge variant="error">Access Revoked</Badge>
                    ) : (
                      <Badge variant="success">Active</Badge>
                    )}

                    {!contact.isPrimary && !contact.accessRevokedAt && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => revokeAccess(contact.id)}
                        disabled={actionLoading === contact.id}
                      >
                        <UserX className="h-4 w-4 mr-2" />
                        Revoke
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <Badge variant="default">No Access</Badge>
                    {contact.email && (
                      <Button
                        size="sm"
                        onClick={() => grantAccess(contact.id)}
                        disabled={actionLoading === contact.id}
                      >
                        <UserCheck className="h-4 w-4 mr-2" />
                        Grant Access
                      </Button>
                    )}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {contacts.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No contacts found
          </CardContent>
        </Card>
      )}
    </div>
  )
}
