"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { sileo } from "sileo"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Trash2, ArrowLeft, Mail, Phone, Edit, UserCheck, UserX, Shield, Key, RefreshCw } from "lucide-react"
import Link from "next/link"
import { FormError } from "@/components/form-error"
import { Breadcrumb } from "@/components/breadcrumb"

type Contact = {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  isPrimary: boolean
  userId?: string | null
  accessGrantedAt?: Date | null
  accessRevokedAt?: Date | null
}

type Client = {
  id: string
  name: string
  type: string
  contacts: Contact[]
  projects: any[]
}

export default function ClientDetailPage() {
  const params = useParams()
  const [client, setClient] = useState<Client | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditContactDialogOpen, setIsEditContactDialogOpen] = useState(false)
  const [isDeleteContactDialogOpen, setIsDeleteContactDialogOpen] = useState(false)
  const [isRevokeAccessDialogOpen, setIsRevokeAccessDialogOpen] = useState(false)
  const [contactToDelete, setContactToDelete] = useState<string | null>(null)
  const [contactToRevokeAccess, setContactToRevokeAccess] = useState<string | null>(null)
  const [contactToEdit, setContactToEdit] = useState<Contact | null>(null)
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    phone: "",
    isPrimary: false,
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [contactValidationErrors, setContactValidationErrors] = useState<Record<string, string>>({})
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const fetchClient = async () => {
    try {
      const response = await fetch(`/api/clients/${params.id}`)
      if (response.ok) {
        const data = await response.json()
        setClient(data)
      }
    } catch (error) {
      console.error("Error fetching client:", error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchClient()
  }, [params.id])

  const handleUpdateClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!client) return

    try {
      // For INDIVIDUAL clients, also update their contact
      const updateData: any = {
        name: client.name,
        type: client.type,
      }

      // If individual, include contact data
      if (client.type === "INDIVIDUAL" && client.contacts.length > 0) {
        updateData.email = client.contacts[0].email
        updateData.phone = client.contacts[0].phone
      }

      const response = await fetch(`/api/clients/${params.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
      })

      if (response.ok) {
        sileo.success({ title: "Cliente actualizado exitosamente" })
        setValidationErrors({})
        fetchClient()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al actualizar el cliente" })
      }
    } catch (error) {
      console.error("Error updating client:", error)
      sileo.error({ title: "Ocurrió un error al actualizar el cliente" })
    }
  }

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const response = await fetch("/api/contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...contactForm,
          clientId: params.id,
        }),
      })

      if (response.ok) {
        setIsDialogOpen(false)
        setContactForm({ name: "", email: "", phone: "", isPrimary: false })
        setContactValidationErrors({})
        sileo.success({ title: "Contacto agregado exitosamente" })
        fetchClient()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setContactValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al agregar el contacto" })
      }
    } catch (error) {
      console.error("Error adding contact:", error)
      sileo.error({ title: "Ocurrió un error al agregar el contacto" })
    }
  }

  const openDeleteContactDialog = (contactId: string) => {
    setContactToDelete(contactId)
    setIsDeleteContactDialogOpen(true)
  }

  const handleDeleteContact = async () => {
    if (!contactToDelete) return

    try {
      const response = await fetch(`/api/contacts/${contactToDelete}`, {
        method: "DELETE",
      })

      if (response.ok) {
        sileo.success({ title: "Contacto eliminado exitosamente" })
        setIsDeleteContactDialogOpen(false)
        setContactToDelete(null)
        fetchClient()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al eliminar el contacto" })
      }
    } catch (error) {
      console.error("Error deleting contact:", error)
      sileo.error({ title: "Ocurrió un error al eliminar el contacto" })
    }
  }

  const openEditContactDialog = (contact: Contact) => {
    setContactToEdit(contact)
    setContactForm({
      name: contact.name,
      email: contact.email || "",
      phone: contact.phone || "",
      isPrimary: contact.isPrimary,
    })
    setContactValidationErrors({})
    setIsEditContactDialogOpen(true)
  }

  const handleUpdateContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contactToEdit) return

    try {
      const response = await fetch(`/api/contacts/${contactToEdit.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(contactForm),
      })

      if (response.ok) {
        setIsEditContactDialogOpen(false)
        setContactToEdit(null)
        setContactForm({ name: "", email: "", phone: "", isPrimary: false })
        setContactValidationErrors({})
        sileo.success({ title: "Contacto actualizado exitosamente" })
        fetchClient()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setContactValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al actualizar el contacto" })
      }
    } catch (error) {
      console.error("Error updating contact:", error)
      sileo.error({ title: "Ocurrió un error al actualizar el contacto" })
    }
  }

  const handleGrantAccess = async (contactId: string) => {
    setActionLoading(contactId)
    try {
      const response = await fetch(`/api/clients/${params.id}/contacts/manage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId })
      })

      if (response.ok) {
        const data = await response.json()
        sileo.success({ title: `Acceso concedido. Contraseña temporal: ${data.temporaryPassword}` })
        fetchClient()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al conceder acceso" })
      }
    } catch (error) {
      console.error("Error granting access:", error)
      sileo.error({ title: "Ocurrió un error al conceder acceso" })
    } finally {
      setActionLoading(null)
    }
  }

  const openRevokeAccessDialog = (contactId: string) => {
    setContactToRevokeAccess(contactId)
    setIsRevokeAccessDialogOpen(true)
  }

  const handleRevokeAccess = async () => {
    if (!contactToRevokeAccess) return

    setActionLoading(contactToRevokeAccess)
    try {
      const response = await fetch(`/api/clients/${params.id}/contacts/manage`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId: contactToRevokeAccess })
      })

      if (response.ok) {
        sileo.success({ title: "Acceso revocado exitosamente" })
        setIsRevokeAccessDialogOpen(false)
        setContactToRevokeAccess(null)
        fetchClient()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al revocar acceso" })
      }
    } catch (error) {
      console.error("Error revoking access:", error)
      sileo.error({ title: "Ocurrió un error al revocar acceso" })
    } finally {
      setActionLoading(null)
    }
  }

  const handleResetPassword = async (contactId: string) => {
    setActionLoading(contactId)
    try {
      const response = await fetch(`/api/clients/${params.id}/contacts/manage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId })
      })

      if (response.ok) {
        const data = await response.json()
        sileo.success({ title: `Contraseña reiniciada. Nueva contraseña temporal: ${data.temporaryPassword}` })
        fetchClient()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al reiniciar contraseña" })
      }
    } catch (error) {
      console.error("Error resetting password:", error)
      sileo.error({ title: "Ocurrió un error al reiniciar contraseña" })
    } finally {
      setActionLoading(null)
    }
  }

  if (isLoading) {
    return <div className="text-center py-12">Cargando...</div>
  }

  if (!client) {
    return <div className="text-center py-12">Cliente no encontrado</div>
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <Breadcrumb items={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Clientes", href: "/dashboard/clients" },
        { label: client.name }
      ]} />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <Link href="/dashboard/clients">
          <Button variant="ghost" size="sm" className="w-fit">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold break-words">{client.name}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {client.type === "COMPANY" ? "Empresa" : "Cliente Individual"}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-2">
        {/* Información del Cliente */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Información del Cliente</CardTitle>
            <CardDescription>Actualizar datos del cliente</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateClient} className="space-y-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo</Label>
                  <Select
                    value={client.type}
                    onValueChange={(value) => {
                      setClient({ ...client, type: value })
                      setValidationErrors({ ...validationErrors, type: "" })
                    }}
                  >
                    <SelectTrigger className={validationErrors.type ? "border-destructive" : ""}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INDIVIDUAL">Individual</SelectItem>
                      <SelectItem value="COMPANY">Empresa</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormError message={validationErrors.type} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">
                    {client.type === "INDIVIDUAL" ? "Nombre Completo" : "Nombre de la Empresa"}
                  </Label>
                  <Input
                    id="name"
                    value={client.name}
                    onChange={(e) => {
                      setClient({ ...client, name: e.target.value })
                      setValidationErrors({ ...validationErrors, name: "" })
                    }}
                    required
                    className={validationErrors.name ? "border-destructive" : ""}
                  />
                  <FormError message={validationErrors.name} />
                </div>
                {client.type === "INDIVIDUAL" && client.contacts.length > 0 && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={client.contacts[0].email || ""}
                        onChange={(e) => {
                          const updatedContacts = [...client.contacts]
                          updatedContacts[0] = { ...updatedContacts[0], email: e.target.value }
                          setClient({ ...client, contacts: updatedContacts })
                          setValidationErrors({ ...validationErrors, email: "" })
                        }}
                        className={validationErrors.email ? "border-destructive" : ""}
                      />
                      <FormError message={validationErrors.email} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Teléfono</Label>
                      <Input
                        id="phone"
                        value={client.contacts[0].phone || ""}
                        onChange={(e) => {
                          const updatedContacts = [...client.contacts]
                          updatedContacts[0] = { ...updatedContacts[0], phone: e.target.value }
                          setClient({ ...client, contacts: updatedContacts })
                          setValidationErrors({ ...validationErrors, phone: "" })
                        }}
                        className={validationErrors.phone ? "border-destructive" : ""}
                      />
                      <FormError message={validationErrors.phone} />
                    </div>
                  </>
                )}
              </div>
              <Button type="submit" className="w-full sm:w-auto">Actualizar Cliente</Button>
            </form>
          </CardContent>
        </Card>

        {/* Para INDIVIDUAL: Card de Acceso al Portal */}
        {client.type === "INDIVIDUAL" && client.contacts.length > 0 && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Acceso al Portal</CardTitle>
              <CardDescription>Gestionar acceso del cliente al portal</CardDescription>
            </CardHeader>
            <CardContent>
              {(() => {
                const contact = client.contacts[0]
                return (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Shield className="h-5 w-5 text-muted-foreground" />
                      <span className="font-medium">Estado del Portal:</span>
                      {contact.userId ? (
                        contact.accessRevokedAt ? (
                          <Badge variant="error">Acceso Revocado</Badge>
                        ) : (
                          <Badge variant="success">Activo</Badge>
                        )
                      ) : (
                        <Badge variant="warning">Sin Acceso</Badge>
                      )}
                    </div>

                    {contact.email ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        {contact.userId ? (
                          <>
                            {!contact.accessRevokedAt && (
                              <Button
                                variant="outline"
                                onClick={() => openRevokeAccessDialog(contact.id)}
                                disabled={actionLoading === contact.id}
                                className="w-full sm:w-auto"
                              >
                                <UserX className="h-4 w-4 mr-2" />
                                Revocar Acceso al Portal
                              </Button>
                            )}
                          </>
                        ) : (
                          <Button
                            onClick={() => handleGrantAccess(contact.id)}
                            disabled={actionLoading === contact.id}
                            className="w-full sm:w-auto"
                          >
                            <UserCheck className="h-4 w-4 mr-2" />
                            Conceder Acceso al Portal
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-3 rounded-md border border-amber-200 dark:border-amber-800">
                        El cliente debe tener un correo electrónico para poder acceder al portal
                      </div>
                    )}

                    {contact.userId && !contact.accessRevokedAt && (
                      <div className="text-sm text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 p-3 rounded-md border border-blue-200 dark:border-blue-800">
                        <p>Este cliente puede iniciar sesión en el portal para ver sus proyectos y reportes.</p>
                      </div>
                    )}
                  </div>
                )
              })()}
            </CardContent>
          </Card>
        )}

        {/* Para COMPANY: Card de Contactos */}
        {client.type === "COMPANY" && (
          <Card className="h-fit">
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                <div>
                  <CardTitle>Contactos</CardTitle>
                  <CardDescription>Administrar contactos de la empresa</CardDescription>
                </div>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="w-full sm:w-auto">
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar Contacto
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <form onSubmit={handleAddContact}>
                    <DialogHeader>
                      <DialogTitle>Agregar Contacto</DialogTitle>
                      <DialogDescription>
                        Agregar un nuevo contacto para este cliente
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label htmlFor="contactName">Nombre</Label>
                        <Input
                          id="contactName"
                          value={contactForm.name}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, name: e.target.value })
                            setContactValidationErrors({ ...contactValidationErrors, name: "" })
                          }}
                          required
                          className={contactValidationErrors.name ? "border-destructive" : ""}
                        />
                        <FormError message={contactValidationErrors.name} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="email">Correo Electrónico</Label>
                        <Input
                          id="email"
                          type="email"
                          value={contactForm.email}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, email: e.target.value })
                            setContactValidationErrors({ ...contactValidationErrors, email: "" })
                          }}
                          className={contactValidationErrors.email ? "border-destructive" : ""}
                        />
                        <FormError message={contactValidationErrors.email} />
                        <p className="text-xs text-muted-foreground">
                          Se requiere al menos correo electrónico o teléfono
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="phone">Teléfono</Label>
                        <Input
                          id="phone"
                          value={contactForm.phone}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, phone: e.target.value })
                            setContactValidationErrors({ ...contactValidationErrors, phone: "" })
                          }}
                          className={contactValidationErrors.phone ? "border-destructive" : ""}
                        />
                        <FormError message={contactValidationErrors.phone} />
                      </div>
                      <div className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id="isPrimary"
                          checked={contactForm.isPrimary}
                          onChange={(e) =>
                            setContactForm({ ...contactForm, isPrimary: e.target.checked })
                          }
                          className="rounded"
                        />
                        <Label htmlFor="isPrimary">Contacto Principal</Label>
                      </div>
                    </div>
                    <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={() => setIsDialogOpen(false)}
                        className="w-full sm:w-auto"
                      >
                        Cancelar
                      </Button>
                      <Button type="submit" className="w-full sm:w-auto">Agregar Contacto</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {client.type === "COMPANY" && client.contacts.length === 0 && (
              <div className="text-sm text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-3 rounded-md mb-4 border border-amber-200 dark:border-amber-800">
                Los clientes tipo empresa deben tener al menos un contacto
              </div>
            )}
            <div className="space-y-3 sm:space-y-4">
              {client.contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aún no hay contactos</p>
              ) : (
                client.contacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 sm:p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium">{contact.name}</p>
                        {contact.isPrimary && (
                          <Badge variant="default" className="text-xs shrink-0">Principal</Badge>
                        )}
                        {contact.userId && (
                          contact.accessRevokedAt ? (
                            <Badge variant="error" className="text-xs shrink-0">Acceso Revocado</Badge>
                          ) : (
                            <Badge variant="success" className="text-xs shrink-0">Activo</Badge>
                          )
                        )}
                        {!contact.userId && contact.email && (
                          <Badge variant="warning" className="text-xs shrink-0">Sin Acceso</Badge>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-sm text-muted-foreground">
                        {contact.email && (
                          <span className="flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5" />
                            {contact.email}
                          </span>
                        )}
                        {contact.phone && (
                          <span className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5" />
                            {contact.phone}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {contact.userId ? (
                        <>
                          {contact.accessRevokedAt ? (
                            <Button
                              size="sm"
                              onClick={() => handleGrantAccess(contact.id)}
                              disabled={actionLoading === contact.id}
                              title="Restaurar acceso al portal"
                            >
                              <RefreshCw className="h-4 w-4 mr-1.5" />
                              Restaurar
                            </Button>
                          ) : (
                            <>
                              {!contact.isPrimary && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openRevokeAccessDialog(contact.id)}
                                  disabled={actionLoading === contact.id}
                                  title="Revocar acceso al portal"
                                >
                                  <UserX className="h-4 w-4 mr-1.5" />
                                  Revocar
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleResetPassword(contact.id)}
                                disabled={actionLoading === contact.id}
                                title="Reiniciar contraseña"
                              >
                                <Key className="h-4 w-4 mr-1.5" />
                                Reiniciar
                              </Button>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          {contact.email && (
                            <Button
                              size="sm"
                              onClick={() => handleGrantAccess(contact.id)}
                              disabled={actionLoading === contact.id}
                              title="Conceder acceso al portal"
                            >
                              <UserCheck className="h-4 w-4 mr-1.5" />
                              Conceder Acceso
                            </Button>
                          )}
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditContactDialog(contact)}
                        title="Editar contacto"
                        className="h-8 w-8"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openDeleteContactDialog(contact.id)}
                        title="Eliminar contacto"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
        )}
      </div>

      {/* Edit Contact Dialog */}
      <Dialog open={isEditContactDialogOpen} onOpenChange={setIsEditContactDialogOpen}>
        <DialogContent>
          <form onSubmit={handleUpdateContact}>
            <DialogHeader>
              <DialogTitle>Editar Contacto</DialogTitle>
              <DialogDescription>
                Actualizar la información del contacto
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="editContactName">Nombre</Label>
                <Input
                  id="editContactName"
                  value={contactForm.name}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, name: e.target.value })
                    setContactValidationErrors({ ...contactValidationErrors, name: "" })
                  }}
                  required
                  className={contactValidationErrors.name ? "border-destructive" : ""}
                />
                <FormError message={contactValidationErrors.name} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="editEmail">Correo Electrónico</Label>
                <Input
                  id="editEmail"
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, email: e.target.value })
                    setContactValidationErrors({ ...contactValidationErrors, email: "" })
                  }}
                  className={contactValidationErrors.email ? "border-destructive" : ""}
                />
                <FormError message={contactValidationErrors.email} />
                <p className="text-xs text-muted-foreground">
                  Se requiere al menos correo electrónico o teléfono
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="editPhone">Teléfono</Label>
                <Input
                  id="editPhone"
                  value={contactForm.phone}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, phone: e.target.value })
                    setContactValidationErrors({ ...contactValidationErrors, phone: "" })
                  }}
                  className={contactValidationErrors.phone ? "border-destructive" : ""}
                />
                <FormError message={contactValidationErrors.phone} />
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="editIsPrimary"
                  checked={contactForm.isPrimary}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, isPrimary: e.target.checked })
                  }
                  className="rounded"
                />
                <Label htmlFor="editIsPrimary">Contacto Principal</Label>
              </div>
            </div>
            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditContactDialogOpen(false)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button type="submit" className="w-full sm:w-auto">Actualizar Contacto</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Contact Confirmation Dialog */}
      <Dialog open={isDeleteContactDialogOpen} onOpenChange={setIsDeleteContactDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar Contacto</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar este contacto? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setIsDeleteContactDialogOpen(false)} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteContact} className="w-full sm:w-auto">
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Access Confirmation Dialog */}
      <Dialog open={isRevokeAccessDialogOpen} onOpenChange={setIsRevokeAccessDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revocar Acceso</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas revocar el acceso a este contacto? Ya no podrá iniciar sesión en el portal.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setIsRevokeAccessDialogOpen(false)} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleRevokeAccess} className="w-full sm:w-auto">
              Revocar Acceso
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
