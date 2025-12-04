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
import { Users as UsersIcon, Plus, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useSession } from "next-auth/react"
import { LoadingSpinner } from "@/components/loading-spinner"
import { FormError } from "@/components/form-error"
import { Badge } from "@/components/ui/badge"

type User = {
  id: string
  name: string
  email: string
  role: string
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
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [roleFilter, setRoleFilter] = useState<string>("ALL")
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
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [editValidationErrors, setEditValidationErrors] = useState<Record<string, string>>({})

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
    }
  }

  const openEditDialog = (user: User) => {
    setSelectedUser(user)
    setEditFormData({
      name: user.name,
      email: user.email,
      role: user.role,
      password: "",
    })
    setEditValidationErrors({})
    setIsEditDialogOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUser) return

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
        setEditFormData({ name: "", email: "", role: "", password: "" })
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

  const canCreateUsers = session?.user?.role === "ADMIN" || session?.user?.role === "SUPERVISOR"
  const canEditUser = (user: User) => {
    if (session?.user?.role === "ADMIN") return user.role !== "ADMIN"
    if (session?.user?.role === "SUPERVISOR") return user.role === "CONSULTANT"
    return false
  }
  const availableRoles = session?.user?.role === "ADMIN"
    ? ["SUPERVISOR", "CONSULTANT"]
    : ["CONSULTANT"]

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

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Usuarios</h1>
          <p className="text-muted-foreground mt-2">Administrar usuarios del sistema y consultores</p>
        </div>
        {canCreateUsers && (
          <Button onClick={() => setIsDialogOpen(true)}>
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
      ) : (
        <>
          {/* Search and Filter UI */}
          <div className="flex gap-4">
            <Input
              placeholder="Buscar por nombre o email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-sm"
            />
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filtrar por rol" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos</SelectItem>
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
                  setSearchTerm("")
                  setRoleFilter("ALL")
                }}
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          <div className="bg-card rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Reportes Creados</TableHead>
                  <TableHead>Fecha Registro</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      {users.length === 0 ? (
                        "No se encontraron usuarios"
                      ) : (
                        "No se encontraron usuarios que coincidan con los filtros"
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUsers.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <UsersIcon className="h-4 w-4 text-muted-foreground" />
                        {user.name}
                      </div>
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <Badge variant={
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
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {canEditUser(user) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditDialog(user)}
                            title="Editar usuario"
                          >
                            <Pencil className="h-4 w-4 text-blue-600" />
                          </Button>
                        )}
                        {canEditUser(user) && (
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
        </div>
        </>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Crear Nuevo Usuario</DialogTitle>
              <DialogDescription>
                Agregar un nuevo {session?.user?.role === "ADMIN" ? "supervisor o consultor" : "consultor"} al sistema
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md p-3 mb-4">
                <p className="text-sm text-blue-800 dark:text-blue-300">
                  Se generará automáticamente una contraseña temporal que se enviará al correo del usuario.
                  El usuario deberá cambiarla en su primer inicio de sesión.
                </p>
              </div>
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
                    setValidationErrors({ ...validationErrors, email: "" })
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
              <Button type="submit">Crear Usuario</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle>Editar Usuario</DialogTitle>
              <DialogDescription>
                Actualizar la información del usuario
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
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
                    setEditValidationErrors({ ...editValidationErrors, email: "" })
                  }}
                  required
                  className={editValidationErrors.email ? "border-destructive" : ""}
                />
                <FormError message={editValidationErrors.email} />
              </div>
              {session?.user?.role === "ADMIN" && (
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
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar Cambios</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Usuario</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar este usuario?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md p-4 mb-4">
              <p className="text-sm text-yellow-800 dark:text-yellow-300">
                <strong>Advertencia:</strong> Esta acción no se puede deshacer fácilmente.
              </p>
            </div>
            {selectedUser && (
              <div className="space-y-2">
                <p className="text-sm"><strong>Usuario:</strong> {selectedUser.name}</p>
                <p className="text-sm"><strong>Email:</strong> {selectedUser.email}</p>
                <p className="text-sm"><strong>Rol:</strong> {selectedUser.role}</p>
                <p className="text-sm"><strong>Reportes creados:</strong> {selectedUser._count.monthlyReports}</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete}>
              Eliminar Usuario
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
