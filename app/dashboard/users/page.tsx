"use client"

import { useEffect, useState } from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Users as UsersIcon, Plus, Pencil, Trash2, Loader2, Key } from "lucide-react"
import { toast } from "sonner"
import { useSession } from "next-auth/react"
import { LoadingSpinner } from "@/components/loading-spinner"
import { FormError } from "@/components/form-error"
import { Badge } from "@/components/ui/badge"
import { Alert } from "@/components/ui/alert"
import { Pagination } from "@/components/pagination"
import { SortableTableHead } from "@/components/sortable-table-head"
import { EmptyState } from "@/components/empty-state"
import { Card } from "@/components/ui/card"

type User = {
  id: string
  name: string
  email: string
  role: string
  canDeletePublishedReports: boolean
  createdAt: string
  _count: {
    monthlyReports: number
  }
}

export default function UsersPage() {
  const { data: session } = useSession()
  const [users, setUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isEditSubmitting, setIsEditSubmitting] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false)
  const [isResetPasswordDialogOpen, setIsResetPasswordDialogOpen] = useState(false)
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [searchTerm, setSearchTerm] = useState("")
  const [roleFilter, setRoleFilter] = useState<string>("ALL")
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(null)
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    role: "CONSULTANT",
    mustChangePassword: true,
  })
  const [editFormData, setEditFormData] = useState({
    name: "",
    email: "",
    role: "",
    password: "",
    canDeletePublishedReports: false,
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [editValidationErrors, setEditValidationErrors] = useState<Record<string, string>>({})

  const validateEmail = (email: string) => {
    if (!email) return ""
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email) ? "" : "Formato de email inválido"
  }

  const fetchUsers = async () => {
    try {
      const response = await fetch("/api/users")
      if (response.status === 403) {
        setError("No tienes permiso para ver usuarios")
      } else if (response.ok) {
        const data = await response.json()
        setUsers(data)
      }
    } catch (error) {
      console.error("Error fetching users:", error)
      setError("Error al cargar usuarios")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchUsers()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        const data = await response.json()
        setIsDialogOpen(false)
        setFormData({ name: "", email: "", role: "CONSULTANT", mustChangePassword: true })
        setValidationErrors({})
        if (data.emailSent) {
          toast.success("¡Usuario creado exitosamente! Se ha enviado un correo con las credenciales.")
        } else {
          toast.success("¡Usuario creado exitosamente! Sin embargo, hubo un error al enviar el correo.")
        }
        fetchUsers()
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

        toast.error(error.error || "Error al crear usuario")
      }
    } catch (error) {
      console.error("Error creating user:", error)
      toast.error("Ocurrió un error al crear el usuario")
    } finally {
      setIsSubmitting(false)
    }
  }

  const openEditDialog = (user: User) => {
    setSelectedUser(user)
    setEditFormData({
      name: user.name,
      email: user.email,
      role: user.role,
      password: "",
      canDeletePublishedReports: user.canDeletePublishedReports,
    })
    setEditValidationErrors({})
    setIsEditDialogOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUser) return

    setIsEditSubmitting(true)
    try {
      const response = await fetch(`/api/users/${selectedUser.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(editFormData),
      })

      if (response.ok) {
        setIsEditDialogOpen(false)
        setSelectedUser(null)
        setEditFormData({ name: "", email: "", role: "", password: "", canDeletePublishedReports: false })
        setEditValidationErrors({})
        toast.success("¡Usuario actualizado exitosamente!")
        fetchUsers()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setEditValidationErrors(errors)
          toast.error("Por favor, corrige los errores en el formulario")
          return
        }

        toast.error(error.error || "Error al actualizar usuario")
      }
    } catch (error) {
      console.error("Error updating user:", error)
      toast.error("Ocurrió un error al actualizar el usuario")
    } finally {
      setIsEditSubmitting(false)
    }
  }

  const openDeleteDialog = (user: User) => {
    setSelectedUser(user)
    setIsDeleteDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!selectedUser) return

    try {
      const response = await fetch(`/api/users/${selectedUser.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setIsDeleteDialogOpen(false)
        setSelectedUser(null)
        toast.success("Usuario eliminado exitosamente")
        fetchUsers()
      } else {
        const error = await response.json()
        toast.error(error.error || "Error al eliminar el usuario")
      }
    } catch (error) {
      console.error("Error deleting user:", error)
      toast.error("Ocurrió un error al eliminar el usuario")
    }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return

    try {
      const deletePromises = Array.from(selectedIds).map(id =>
        fetch(`/api/users/${id}`, { method: "DELETE" })
      )

      const results = await Promise.all(deletePromises)
      const successCount = results.filter(r => r.ok).length
      const failCount = results.length - successCount

      setIsBulkDeleteDialogOpen(false)
      setSelectedIds(new Set())

      if (failCount === 0) {
        toast.success(`${successCount} usuario${successCount !== 1 ? 's' : ''} eliminado${successCount !== 1 ? 's' : ''} exitosamente`)
      } else {
        toast.warning(`${successCount} eliminado${successCount !== 1 ? 's' : ''}, ${failCount} fallido${failCount !== 1 ? 's' : ''}`)
      }

      fetchUsers()
    } catch (error) {
      console.error("Error deleting users:", error)
      toast.error("Ocurrió un error al eliminar los usuarios")
    }
  }

  const openResetPasswordDialog = (user: User) => {
    setSelectedUser(user)
    setIsResetPasswordDialogOpen(true)
  }

  const handleResetPassword = async () => {
    if (!selectedUser) return

    setIsResettingPassword(true)
    try {
      const response = await fetch(`/api/users/${selectedUser.id}/reset-password`, {
        method: "POST",
      })

      if (response.ok) {
        const data = await response.json()
        setIsResetPasswordDialogOpen(false)
        setSelectedUser(null)

        if (data.emailSent) {
          toast.success(
            `Contraseña restablecida exitosamente. Se ha enviado un correo a ${selectedUser.email} con las nuevas credenciales.`,
            { duration: 5000 }
          )
        } else {
          toast.warning(
            `Contraseña restablecida, pero hubo un error al enviar el correo. Por favor, contacta al usuario directamente.`,
            { duration: 7000 }
          )
        }
      } else {
        const error = await response.json()
        toast.error(error.error || "Error al restablecer contraseña")
      }
    } catch (error) {
      console.error("Error resetting password:", error)
      toast.error("Ocurrió un error al restablecer la contraseña")
    } finally {
      setIsResettingPassword(false)
    }
  }

  const canCreateUsers = session?.user?.role === "SUPERADMIN" || session?.user?.role === "ADMIN" || session?.user?.role === "SUPERVISOR"
  const canEditUser = (user: User) => {
    // SUPERADMIN cannot be edited by anyone (there's only one)
    if (user.role === "SUPERADMIN") return false

    if (session?.user?.role === "SUPERADMIN") return true // SUPERADMIN can edit anyone except another SUPERADMIN
    if (session?.user?.role === "ADMIN") return user.role !== "ADMIN" // ADMIN can't edit other ADMIN users
    if (session?.user?.role === "SUPERVISOR") return user.role === "CONSULTANT"
    return false
  }
  const canDeleteUser = (user: User) => {
    // SUPERADMIN cannot be deleted by anyone (there's only one)
    if (user.role === "SUPERADMIN") return false

    if (session?.user?.role === "SUPERADMIN") return true // SUPERADMIN can delete anyone except SUPERADMIN
    if (session?.user?.role === "ADMIN") return user.role !== "ADMIN" // ADMIN can't delete other ADMIN users
    if (session?.user?.role === "SUPERVISOR") return user.role === "CONSULTANT"
    return false
  }
  const canResetPassword = (user: User) => {
    // SUPERADMIN password cannot be reset
    if (user.role === "SUPERADMIN") return false

    // Cannot reset your own password (should use change password)
    if (user.id === session?.user?.id) return false

    // SUPERADMIN can reset anyone's password (except another SUPERADMIN)
    if (session?.user?.role === "SUPERADMIN") return true

    // ADMIN can reset SUPERVISOR and CONSULTANT passwords
    if (session?.user?.role === "ADMIN") {
      return user.role === "SUPERVISOR" || user.role === "CONSULTANT"
    }

    // SUPERVISOR can reset CONSULTANT passwords only
    if (session?.user?.role === "SUPERVISOR") {
      return user.role === "CONSULTANT"
    }

    return false
  }
  const availableRoles = session?.user?.role === "SUPERADMIN"
    ? ["ADMIN", "SUPERVISOR", "CONSULTANT"]  // SUPERADMIN can create any role
    : session?.user?.role === "ADMIN"
    ? ["SUPERVISOR", "CONSULTANT"]  // ADMIN can create SUPERVISOR and CONSULTANT
    : ["CONSULTANT"]  // SUPERVISOR can create only CONSULTANT

  // Filter users
  const filteredUsers = users.filter(user => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesRole =
      roleFilter === "ALL" ||
      user.role === roleFilter

    return matchesSearch && matchesRole
  })

  // Sort users
  const sortedUsers = sortField && sortDirection
    ? [...filteredUsers].sort((a, b) => {
        let aVal: any
        let bVal: any

        switch (sortField) {
          case "name":
            aVal = a.name.toLowerCase()
            bVal = b.name.toLowerCase()
            break
          case "email":
            aVal = a.email.toLowerCase()
            bVal = b.email.toLowerCase()
            break
          case "role":
            aVal = a.role
            bVal = b.role
            break
          case "createdAt":
            aVal = new Date(a.createdAt).getTime()
            bVal = new Date(b.createdAt).getTime()
            break
          default:
            return 0
        }

        if (sortDirection === "asc") {
          return aVal > bVal ? 1 : aVal < bVal ? -1 : 0
        } else {
          return aVal < bVal ? 1 : aVal > bVal ? -1 : 0
        }
      })
    : filteredUsers

  // Pagination
  const totalPages = Math.ceil(sortedUsers.length / itemsPerPage)
  const paginatedUsers = sortedUsers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  // Handle sorting
  const handleSort = (field: string) => {
    if (sortField === field) {
      // Cycle through: asc -> desc -> null
      if (sortDirection === "asc") {
        setSortDirection("desc")
      } else if (sortDirection === "desc") {
        setSortField(null)
        setSortDirection(null)
      }
    } else {
      setSortField(field)
      setSortDirection("asc")
    }
  }

  // Reset to page 1 when filters change
  const handleSearchChange = (value: string) => {
    setSearchTerm(value)
    setCurrentPage(1)
  }

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value)
    setCurrentPage(1)
  }

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value)
    setCurrentPage(1)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Usuarios</h1>
          <p className="text-muted-foreground mt-2">Administrar usuarios del sistema y consultores</p>
        </div>
        {canCreateUsers && (
          <Button onClick={() => setIsDialogOpen(true)} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Crear Usuario
          </Button>
        )}
      </div>

      {error && (
        <div className="text-center py-8">
          <p className="text-destructive mb-4">{error}</p>
          <Button onClick={fetchUsers}>Reintentar</Button>
        </div>
      )}

      {isLoading ? (
        <LoadingSpinner message="Cargando usuarios..." />
      ) : users.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="No hay usuarios"
          description="Comienza creando tu primer usuario. Los usuarios pueden acceder al sistema y gestionar reportes."
          action={canCreateUsers ? {
            label: "Crear Usuario",
            onClick: () => setIsDialogOpen(true)
          } : undefined}
        />
      ) : (
        <>
          {/* Search and Filter UI */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            <Input
              placeholder="Buscar por nombre o email..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full sm:max-w-sm"
            />
            <Select value={roleFilter} onValueChange={handleRoleFilterChange}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filtrar por rol" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos</SelectItem>
                <SelectItem value="SUPERADMIN">Superadmin</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
                <SelectItem value="SUPERVISOR">Supervisor</SelectItem>
                <SelectItem value="CONSULTANT">Consultor</SelectItem>
              </SelectContent>
            </Select>
            {(searchTerm || roleFilter !== "ALL") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  handleSearchChange("")
                  handleRoleFilterChange("ALL")
                }}
                className="w-full sm:w-auto"
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          {/* Bulk Actions Bar */}
          {selectedIds.size > 0 && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 p-4 bg-accent rounded-md border mb-4">
              <span className="text-sm font-medium text-center sm:text-left">{selectedIds.size} seleccionado{selectedIds.size !== 1 ? 's' : ''}</span>
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setIsBulkDeleteDialogOpen(true)}
                  className="w-full sm:w-auto"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Eliminar seleccionados
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedIds(new Set())}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          {/* Desktop Table View */}
          <div className="hidden md:block bg-card rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={paginatedUsers.length > 0 && paginatedUsers.filter(u => canDeleteUser(u)).every(u => selectedIds.has(u.id))}
                      onChange={(e) => {
                        const newSet = new Set(selectedIds)
                        if (e.target.checked) {
                          // Only select users that can be deleted
                          paginatedUsers.filter(u => canDeleteUser(u)).forEach(u => newSet.add(u.id))
                        } else {
                          paginatedUsers.forEach(u => newSet.delete(u.id))
                        }
                        setSelectedIds(newSet)
                      }}
                      aria-label="Seleccionar todos"
                    />
                  </TableHead>
                  <SortableTableHead
                    label="Nombre"
                    field="name"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <SortableTableHead
                    label="Email"
                    field="email"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <SortableTableHead
                    label="Rol"
                    field="role"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <TableHead>Reportes Creados</TableHead>
                  <SortableTableHead
                    label="Fecha Registro"
                    field="createdAt"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {filteredUsers.length === 0 ? (
                        "No se encontraron usuarios que coincidan con los filtros"
                      ) : (
                        "No hay usuarios en esta página"
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedUsers.map((user) => (
                  <TableRow 
                    key={user.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => canEditUser(user) && openEditDialog(user)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(user.id)}
                        disabled={!canDeleteUser(user)}
                        onChange={(e) => {
                          const newSet = new Set(selectedIds)
                          if (e.target.checked) {
                            newSet.add(user.id)
                          } else {
                            newSet.delete(user.id)
                          }
                          setSelectedIds(newSet)
                        }}
                        aria-label={`Seleccionar ${user.name}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <UsersIcon className="h-4 w-4 text-muted-foreground" />
                        {user.name}
                      </div>
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <Badge variant={
                        user.role === "SUPERADMIN" ? "error" :
                        user.role === "ADMIN" ? "purple" :
                        user.role === "SUPERVISOR" ? "info" : "success"
                      }>
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell>{user._count.monthlyReports}</TableCell>
                    <TableCell>
                      {new Date(user.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-2">
                        {canResetPassword(user) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openResetPasswordDialog(user)}
                            title="Restablecer contraseña"
                            disabled={isResettingPassword}
                          >
                            <Key className="h-4 w-4 text-blue-600" />
                          </Button>
                        )}
                        {canDeleteUser(user) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDeleteDialog(user)}
                            title="Eliminar usuario"
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {filteredUsers.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredUsers.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={handleItemsPerPageChange}
            />
          )}
        </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {paginatedUsers.length === 0 ? (
              <Card className="p-6">
                <p className="text-center text-muted-foreground">
                  {filteredUsers.length === 0 ? (
                    "No se encontraron usuarios que coincidan con los filtros"
                  ) : (
                    "No hay usuarios en esta página"
                  )}
                </p>
              </Card>
            ) : (
              paginatedUsers.map((user) => (
                <Card
                  key={user.id}
                  className={`p-4 ${canEditUser(user) ? 'cursor-pointer hover:bg-muted/50 active:bg-muted' : ''}`}
                  onClick={() => canEditUser(user) && openEditDialog(user)}
                >
                  <div className="space-y-3">
                    {/* Header with checkbox and name */}
                    <div className="flex items-start gap-3">
                      <div onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.has(user.id)}
                          disabled={!canDeleteUser(user)}
                          onChange={(e) => {
                            const newSet = new Set(selectedIds)
                            if (e.target.checked) {
                              newSet.add(user.id)
                            } else {
                              newSet.delete(user.id)
                            }
                            setSelectedIds(newSet)
                          }}
                          aria-label={`Seleccionar ${user.name}`}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <UsersIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          <h3 className="font-semibold text-base truncate">{user.name}</h3>
                        </div>
                        <p className="text-sm text-muted-foreground truncate">{user.email}</p>
                        <div className="mt-2">
                          <Badge variant={
                            user.role === "SUPERADMIN" ? "error" :
                            user.role === "ADMIN" ? "purple" :
                            user.role === "SUPERVISOR" ? "info" : "success"
                          } className="text-xs">
                            {user.role}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-2 text-center pt-2 border-t">
                      <div>
                        <p className="text-xs text-muted-foreground">Reportes Creados</p>
                        <p className="text-sm font-semibold">{user._count.monthlyReports}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Fecha Registro</p>
                        <p className="text-sm font-semibold">
                          {new Date(user.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    {(canResetPassword(user) || canDeleteUser(user)) && (
                      <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-3 border-t">
                        {canResetPassword(user) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              openResetPasswordDialog(user)
                            }}
                            title="Restablecer contraseña"
                            disabled={isResettingPassword}
                            className="w-full"
                          >
                            <Key className="h-4 w-4 mr-2" />
                            Restablecer Contraseña
                          </Button>
                        )}
                        {canDeleteUser(user) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              openDeleteDialog(user)
                            }}
                            title="Eliminar usuario"
                            className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Eliminar
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>

          {/* Mobile Pagination */}
          <div className="md:hidden">
            {filteredUsers.length > 0 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredUsers.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={handleItemsPerPageChange}
              />
            )}
          </div>
        </>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleSubmit} className="flex flex-col h-full">
            <DialogHeader>
              <DialogTitle>Crear Nuevo Usuario</DialogTitle>
              <DialogDescription>
                Agregar un nuevo {session?.user?.role === "ADMIN" ? "supervisor o consultor" : "consultor"} al sistema
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4 overflow-y-auto flex-1 -mx-6 px-6">
              <Alert variant="info">
                <strong>Nota:</strong> Se generará automáticamente una contraseña temporal que se enviará al correo del usuario.
                El usuario deberá cambiarla en su primer inicio de sesión.
              </Alert>
              <div className="space-y-2">
                <Label htmlFor="name">Nombre Completo *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({ ...formData, name: e.target.value })
                    setValidationErrors({ ...validationErrors, name: "" })
                  }}
                  required
                  placeholder="Juan Pérez"
                  className={validationErrors.name ? "border-destructive" : ""}
                />
                <FormError message={validationErrors.name} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value })
                    setValidationErrors({
                      ...validationErrors,
                      email: validateEmail(e.target.value)
                    })
                  }}
                  onBlur={() => {
                    setValidationErrors({
                      ...validationErrors,
                      email: validateEmail(formData.email)
                    })
                  }}
                  required
                  placeholder="juan@example.com"
                  className={validationErrors.email ? "border-destructive" : ""}
                />
                <FormError message={validationErrors.email} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="role">Rol *</Label>
                <Select
                  value={formData.role}
                  onValueChange={(value) => {
                    setFormData({ ...formData, role: value })
                    setValidationErrors({ ...validationErrors, role: "" })
                  }}
                  required
                >
                  <SelectTrigger className={validationErrors.role ? "border-destructive" : ""}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableRoles.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormError message={validationErrors.role} />
                {session?.user?.role === "SUPERVISOR" && (
                  <p className="text-xs text-muted-foreground">Como supervisor, solo puedes crear consultores</p>
                )}
              </div>
              <div className="flex items-start space-x-3 py-3 px-4 bg-accent rounded-md border">
                <Checkbox
                  id="mustChangePassword"
                  checked={formData.mustChangePassword}
                  onChange={(e) => setFormData({ ...formData, mustChangePassword: e.target.checked })}
                />
                <div className="flex-1">
                  <Label htmlFor="mustChangePassword" className="cursor-pointer font-medium">
                    Forzar cambio de contraseña en el primer inicio de sesión
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Si está activado, el usuario deberá cambiar su contraseña temporal al iniciar sesión por primera vez
                  </p>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creando...
                  </>
                ) : (
                  "Crear Usuario"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleEditSubmit} className="flex flex-col h-full">
            <DialogHeader>
              <DialogTitle>Editar Usuario</DialogTitle>
              <DialogDescription>
                Actualizar la información del usuario
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4 overflow-y-auto flex-1 -mx-6 px-6">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Nombre Completo *</Label>
                <Input
                  id="edit-name"
                  value={editFormData.name}
                  onChange={(e) => {
                    setEditFormData({ ...editFormData, name: e.target.value })
                    setEditValidationErrors({ ...editValidationErrors, name: "" })
                  }}
                  required
                  className={editValidationErrors.name ? "border-destructive" : ""}
                />
                <FormError message={editValidationErrors.name} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email *</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => {
                    setEditFormData({ ...editFormData, email: e.target.value })
                    setEditValidationErrors({
                      ...editValidationErrors,
                      email: validateEmail(e.target.value)
                    })
                  }}
                  onBlur={() => {
                    setEditValidationErrors({
                      ...editValidationErrors,
                      email: validateEmail(editFormData.email)
                    })
                  }}
                  required
                  className={editValidationErrors.email ? "border-destructive" : ""}
                />
                <FormError message={editValidationErrors.email} />
              </div>
              {(session?.user?.role === "SUPERADMIN" || session?.user?.role === "ADMIN") && (
                <div className="space-y-2">
                  <Label htmlFor="edit-role">Rol *</Label>
                  <Select
                    value={editFormData.role}
                    onValueChange={(value) => {
                      setEditFormData({ ...editFormData, role: value })
                      setEditValidationErrors({ ...editValidationErrors, role: "" })
                    }}
                  >
                    <SelectTrigger className={editValidationErrors.role ? "border-destructive" : ""}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableRoles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormError message={editValidationErrors.role} />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="edit-password">Nueva Contraseña (opcional)</Label>
                <Input
                  id="edit-password"
                  type="password"
                  value={editFormData.password}
                  onChange={(e) => {
                    setEditFormData({ ...editFormData, password: e.target.value })
                    setEditValidationErrors({ ...editValidationErrors, password: "" })
                  }}
                  placeholder="Dejar vacío para mantener la actual"
                  minLength={6}
                  className={editValidationErrors.password ? "border-destructive" : ""}
                />
                <FormError message={editValidationErrors.password} />
                {!editValidationErrors.password && (
                  <p className="text-xs text-muted-foreground">Mínimo 6 caracteres si se cambia</p>
                )}
              </div>
              {/* Permission checkbox - only for SUPERADMIN/ADMIN */}
              {(session?.user?.role === "SUPERADMIN" || session?.user?.role === "ADMIN") && (
                <div className="flex items-start space-x-3 py-3 px-4 bg-accent rounded-md border">
                  <Checkbox
                    id="canDeletePublishedReports"
                    checked={editFormData.canDeletePublishedReports}
                    onChange={(e) => setEditFormData({ ...editFormData, canDeletePublishedReports: e.target.checked })}
                  />
                  <div className="flex-1">
                    <Label htmlFor="canDeletePublishedReports" className="cursor-pointer font-medium">
                      Permitir eliminar reportes publicados
                    </Label>
                    <p className="text-xs text-muted-foreground mt-1">
                      Si está activado, este supervisor podrá eliminar reportes publicados. Por defecto, solo pueden eliminar borradores.
                    </p>
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isEditSubmitting}>
                {isEditSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  "Guardar Cambios"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Eliminar Usuario</DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente este usuario y todos sus datos asociados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 overflow-y-auto flex-1 -mx-6 px-6">
            {selectedUser && (
              <>
                <Alert variant="warning">
                  <strong>Advertencia:</strong> Se eliminarán los siguientes datos:
                  <ul className="list-disc ml-5 mt-2">
                    <li>{selectedUser._count.monthlyReports} reportes mensuales creados</li>
                    <li>Todas las actividades registradas en esos reportes</li>
                    <li>Historial de acceso al sistema</li>
                  </ul>
                </Alert>
                <div className="mt-4 space-y-2">
                  <p className="text-sm"><strong>Usuario:</strong> {selectedUser.name}</p>
                  <p className="text-sm"><strong>Email:</strong> {selectedUser.email}</p>
                  <p className="text-sm"><strong>Rol:</strong> {selectedUser.role}</p>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete}>
              Eliminar Permanentemente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Eliminar Múltiples Usuarios</DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente {selectedIds.size} usuario{selectedIds.size !== 1 ? 's' : ''} y todos sus datos asociados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 overflow-y-auto flex-1 -mx-6 px-6">
            <Alert variant="warning">
              <strong>Advertencia:</strong> Esta acción no se puede deshacer. Se eliminarán:
              <ul className="list-disc ml-5 mt-2">
                <li>{selectedIds.size} usuario{selectedIds.size !== 1 ? 's' : ''}</li>
                <li>Todos los reportes mensuales creados por estos usuarios</li>
                <li>Todas las actividades registradas en esos reportes</li>
              </ul>
            </Alert>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsBulkDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={handleBulkDelete}>
              Eliminar {selectedIds.size} Usuario{selectedIds.size !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Confirmation Dialog */}
      <Dialog open={isResetPasswordDialogOpen} onOpenChange={setIsResetPasswordDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Restablecer Contraseña</DialogTitle>
            <DialogDescription>
              Se generará una nueva contraseña temporal para este usuario.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 overflow-y-auto flex-1 -mx-6 px-6">
            {selectedUser && (
              <>
                <Alert variant="info">
                  <strong>Información:</strong> Al confirmar esta acción:
                  <ul className="list-disc ml-5 mt-2">
                    <li>Se generará automáticamente una contraseña temporal segura</li>
                    <li>Se enviará un correo electrónico a <strong>{selectedUser.email}</strong> con las nuevas credenciales</li>
                    <li>El usuario deberá cambiar la contraseña en su próximo inicio de sesión</li>
                    <li>La contraseña actual dejará de funcionar inmediatamente</li>
                  </ul>
                </Alert>
                <div className="mt-4 p-4 bg-muted rounded-lg space-y-2">
                  <p className="text-sm font-medium">Usuario a restablecer:</p>
                  <div className="space-y-1">
                    <p className="text-sm"><strong>Nombre:</strong> {selectedUser.name}</p>
                    <p className="text-sm"><strong>Email:</strong> {selectedUser.email}</p>
                    <p className="text-sm"><strong>Rol:</strong> {selectedUser.role}</p>
                  </div>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsResetPasswordDialogOpen(false)
                setSelectedUser(null)
              }}
              disabled={isResettingPassword}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleResetPassword}
              disabled={isResettingPassword}
            >
              {isResettingPassword ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Restableciendo...
                </>
              ) : (
                "Confirmar Restablecimiento"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
