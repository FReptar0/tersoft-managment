"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Trash2, ArrowLeft, Mail, Phone, Edit } from "lucide-react"
import Link from "next/link"
import { FormError } from "@/components/form-error"
import { Breadcrumb } from "@/components/breadcrumb"

type Contact = {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  isPrimary: boolean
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
  const [contactToDelete, setContactToDelete] = useState<string | null>(null)
  const [contactToEdit, setContactToEdit] = useState<Contact | null>(null)
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    phone: "",
    isPrimary: false,
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [contactValidationErrors, setContactValidationErrors] = useState<Record<string, string>>({})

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
        toast.success("Cliente actualizado exitosamente")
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
          toast.error("Por favor, corrige los errores en el formulario")
          return
        }

        toast.error(error.error || "Error al actualizar el cliente")
      }
    } catch (error) {
      console.error("Error updating client:", error)
      toast.error("Ocurrió un error al actualizar el cliente")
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
        toast.success("Contacto agregado exitosamente")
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
          toast.error("Por favor, corrige los errores en el formulario")
          return
        }

        toast.error(error.error || "Error al agregar el contacto")
      }
    } catch (error) {
      console.error("Error adding contact:", error)
      toast.error("Ocurrió un error al agregar el contacto")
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
        toast.success("Contacto eliminado exitosamente")
        setIsDeleteContactDialogOpen(false)
        setContactToDelete(null)
        fetchClient()
      } else {
        const error = await response.json()
        toast.error(error.error || "Error al eliminar el contacto")
      }
    } catch (error) {
      console.error("Error deleting contact:", error)
      toast.error("Ocurrió un error al eliminar el contacto")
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
        toast.success("Contacto actualizado exitosamente")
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
          toast.error("Por favor, corrige los errores en el formulario")
          return
        }

        toast.error(error.error || "Error al actualizar el contacto")
      }
    } catch (error) {
      console.error("Error updating contact:", error)
      toast.error("Ocurrió un error al actualizar el contacto")
    }
  }

  if (isLoading) {
    return <div className="text-center py-12">Cargando...</div>
  }

  if (!client) {
    return <div className="text-center py-12">Cliente no encontrado</div>
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Clientes", href: "/dashboard/clients" },
        { label: client.name }
      ]} />

      <div className="flex items-center gap-4">
        <Link href="/dashboard/clients">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">{client.name}</h1>
          <p className="text-muted-foreground mt-2">
            {client.type === "COMPANY" ? "Empresa" : "Individual"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Información del Cliente</CardTitle>
            <CardDescription>Actualizar datos del cliente</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateClient} className="space-y-4">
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
                    <Label htmlFor="phone">Phone</Label>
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
              <Button type="submit">Actualizar Cliente</Button>
            </form>
          </CardContent>
        </Card>

        {client.type === "COMPANY" && (
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Contactos</CardTitle>
                  <CardDescription>Administrar contactos de la empresa</CardDescription>
                </div>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar
                  </Button>
                </DialogTrigger>
                <DialogContent>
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
                    <DialogFooter>
                      <Button type="submit">Agregar Contacto</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {client.type === "COMPANY" && client.contacts.length === 0 && (
              <div className="text-sm text-amber-600 bg-amber-50 p-3 rounded-md mb-4">
                Los clientes tipo empresa deben tener al menos un contacto
              </div>
            )}
            <div className="space-y-3">
              {client.contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aún no hay contactos</p>
              ) : (
                client.contacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="flex items-start justify-between p-3 border rounded-lg"
                  >
                    <div className="space-y-1">
                      <p className="font-medium">{contact.name}</p>
                      {contact.email && (
                        <p className="text-sm text-gray-600 flex items-center gap-2">
                          <Mail className="h-3 w-3" />
                          {contact.email}
                        </p>
                      )}
                      {contact.phone && (
                        <p className="text-sm text-gray-600 flex items-center gap-2">
                          <Phone className="h-3 w-3" />
                          {contact.phone}
                        </p>
                      )}
                      {contact.isPrimary && (
                        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
                          Principal
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditContactDialog(contact)}
                        title="Editar contacto"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openDeleteContactDialog(contact.id)}
                        title="Eliminar contacto"
                      >
                        <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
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
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditContactDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Actualizar Contacto</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Contact Confirmation Dialog */}
      <Dialog open={isDeleteContactDialogOpen} onOpenChange={setIsDeleteContactDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Contacto</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar este contacto?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteContactDialogOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteContact}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
