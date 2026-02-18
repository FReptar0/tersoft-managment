"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Breadcrumb } from "@/components/breadcrumb"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Shield, Plus, Pencil, Trash2, Loader2, Users, Lock, Settings, Mail } from "lucide-react"
import { sileo } from "sileo"
import { LoadingSpinner } from "@/components/loading-spinner"
import { EmptyState } from "@/components/empty-state"
import { usePermissions } from "@/lib/hooks/use-permissions"

type Role = {
  id: string
  name: string
  slug: string
  description: string | null
  level: number
  isSystemRole: boolean
  isClientRole: boolean
  receivesWeeklySummary: boolean
  userCount: number
  canManage: boolean
  canAssign: boolean
}

export default function RolesPage() {
  const router = useRouter()
  const { can, roleLevel } = usePermissions()
  const [roles, setRoles] = useState<Role[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")

  // Create dialog state
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    slug: "",
    description: "",
    level: 10,
  })

  // Delete dialog state
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null)

  const canChangeRole = can("users", "change_role")

  const fetchRoles = async () => {
    try {
      const response = await fetch("/api/roles")
      if (response.status === 403) {
        setError("No tienes permiso para ver roles")
        return
      }
      if (response.ok) {
        const data = await response.json()
        setRoles(data)
      } else {
        setError("Error al cargar roles")
      }
    } catch (error) {
      console.error("Error fetching roles:", error)
      setError("Error al cargar roles")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchRoles()
  }, [])

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  }

  const handleNameChange = (name: string) => {
    setFormData({
      ...formData,
      name,
      slug: generateSlug(name),
    })
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      const response = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        const newRole = await response.json()
        sileo.success({ title: "Rol creado exitosamente" })
        setIsCreateDialogOpen(false)
        setFormData({ name: "", slug: "", description: "", level: 10 })
        fetchRoles()
        // Navigate to permissions editor
        router.push(`/dashboard/roles/${newRole.id}`)
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al crear rol" })
      }
    } catch (error) {
      console.error("Error creating role:", error)
      sileo.error({ title: "Error al crear rol" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const openDeleteDialog = (role: Role) => {
    setRoleToDelete(role)
    setIsDeleteDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!roleToDelete) return

    try {
      const response = await fetch(`/api/roles/${roleToDelete.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        sileo.success({ title: "Rol eliminado exitosamente" })
        setIsDeleteDialogOpen(false)
        setRoleToDelete(null)
        fetchRoles()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al eliminar rol" })
      }
    } catch (error) {
      console.error("Error deleting role:", error)
      sileo.error({ title: "Error al eliminar rol" })
    }
  }

  const getLevelBadgeVariant = (level: number) => {
    if (level >= 80) return "error"
    if (level >= 60) return "purple"
    if (level >= 40) return "info"
    return "success"
  }

  if (isLoading) {
    return <LoadingSpinner message="Cargando roles..." />
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-destructive mb-4">{error}</p>
        <Button onClick={fetchRoles}>Reintentar</Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Roles y Permisos" }]} />
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Roles y Permisos</h1>
          <p className="text-muted-foreground mt-2">
            Administrar roles del sistema y sus permisos
          </p>
        </div>
        {canChangeRole && (
          <Button onClick={() => setIsCreateDialogOpen(true)} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Crear Rol
          </Button>
        )}
      </div>

      {roles.length === 0 ? (
        <EmptyState
          icon={Shield}
          title="No hay roles"
          description="No se encontraron roles en el sistema."
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-card rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rol</TableHead>
                  <TableHead>Nivel</TableHead>
                  <TableHead>Usuarios</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Resumen Semanal</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((role) => (
                  <TableRow
                    key={role.id}
                    className={role.canManage ? "cursor-pointer hover:bg-muted/50" : ""}
                    onClick={() => role.canManage && router.push(`/dashboard/roles/${role.id}`)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-md">
                          <Shield className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <div className="font-medium flex items-center gap-2">
                            {role.name}
                            {role.isSystemRole && (
                              <span title="Rol del sistema"><Lock className="h-3 w-3 text-muted-foreground" /></span>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">{role.slug}</div>
                          {role.description && (
                            <div className="text-xs text-muted-foreground mt-1">{role.description}</div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getLevelBadgeVariant(role.level)}>
                        Nivel {role.level}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <span>{role.userCount}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {role.isSystemRole && (
                          <Badge variant="default">Sistema</Badge>
                        )}
                        {role.isClientRole && (
                          <Badge variant="info">Cliente</Badge>
                        )}
                        {!role.isSystemRole && !role.isClientRole && (
                          <Badge variant="success">Personalizado</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {role.receivesWeeklySummary ? (
                        <div className="flex items-center gap-2 text-green-600">
                          <Mail className="h-4 w-4" />
                          <span className="text-sm">Sí</span>
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">No</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-2">
                        {role.canManage && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => router.push(`/dashboard/roles/${role.id}`)}
                            title="Configurar permisos"
                          >
                            <Settings className="h-4 w-4 text-primary" />
                          </Button>
                        )}
                        {role.canManage && !role.isSystemRole && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDeleteDialog(role)}
                            title="Eliminar rol"
                            disabled={role.userCount > 0}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {roles.map((role) => (
              <Card
                key={role.id}
                className={`p-4 ${role.canManage ? "cursor-pointer hover:bg-muted/50 active:bg-muted" : ""}`}
                onClick={() => role.canManage && router.push(`/dashboard/roles/${role.id}`)}
              >
                <div className="space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary/10 rounded-md">
                        <Shield className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <div className="font-semibold flex items-center gap-2">
                          {role.name}
                          {role.isSystemRole && (
                            <Lock className="h-3 w-3 text-muted-foreground" />
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground">{role.slug}</div>
                      </div>
                    </div>
                    <Badge variant={getLevelBadgeVariant(role.level)}>
                      Nivel {role.level}
                    </Badge>
                  </div>

                  {role.description && (
                    <p className="text-sm text-muted-foreground">{role.description}</p>
                  )}

                  {/* Stats */}
                  <div className="flex items-center flex-wrap gap-4 pt-2 border-t">
                    <div className="flex items-center gap-2 text-sm">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span>{role.userCount} usuarios</span>
                    </div>
                    {role.receivesWeeklySummary && (
                      <div className="flex items-center gap-1 text-sm text-green-600">
                        <Mail className="h-4 w-4" />
                        <span>Resumen semanal</span>
                      </div>
                    )}
                    <div className="flex gap-1">
                      {role.isSystemRole && <Badge variant="default">Sistema</Badge>}
                      {role.isClientRole && <Badge variant="info">Cliente</Badge>}
                      {!role.isSystemRole && !role.isClientRole && (
                        <Badge variant="success">Personalizado</Badge>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  {role.canManage && (
                    <div className="flex gap-2 pt-2 border-t" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => router.push(`/dashboard/roles/${role.id}`)}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        Permisos
                      </Button>
                      {!role.isSystemRole && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteDialog(role)}
                          disabled={role.userCount > 0}
                          className="text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Create Role Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>Crear Nuevo Rol</DialogTitle>
              <DialogDescription>
                Crear un nuevo rol personalizado. Después podrás configurar sus permisos.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre del Rol *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Ej: Auditor"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="slug">Identificador (slug)</Label>
                <Input
                  id="slug"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  placeholder="auditor"
                  pattern="^[a-z0-9-]+$"
                  title="Solo letras minúsculas, números y guiones"
                />
                <p className="text-xs text-muted-foreground">
                  Se genera automáticamente del nombre
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Descripción</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Descripción del rol..."
                  rows={2}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="level">Nivel de Jerarquía (0-{roleLevel - 1})</Label>
                <Input
                  id="level"
                  type="number"
                  min={0}
                  max={roleLevel - 1}
                  value={formData.level}
                  onChange={(e) => setFormData({ ...formData, level: parseInt(e.target.value) || 0 })}
                />
                <p className="text-xs text-muted-foreground">
                  Nivel más alto = mayor autoridad (ej. 100 = SuperAdmin, 10 = Cliente).
                  Usuarios de mayor nivel pueden gestionar a los de menor nivel.
                  Tu nivel actual es {roleLevel}.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creando...
                  </>
                ) : (
                  "Crear Rol e Ir a Permisos"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Eliminar Rol</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar este rol?
            </DialogDescription>
          </DialogHeader>
          {roleToDelete && (
            <div className="py-4">
              <div className="flex items-center gap-3 p-3 bg-muted rounded-md">
                <Shield className="h-5 w-5 text-muted-foreground" />
                <div>
                  <div className="font-medium">{roleToDelete.name}</div>
                  <div className="text-sm text-muted-foreground">{roleToDelete.slug}</div>
                </div>
              </div>
              {roleToDelete.userCount > 0 && (
                <p className="mt-3 text-sm text-destructive">
                  Este rol tiene {roleToDelete.userCount} usuario(s) asignado(s).
                  Debes reasignarlos antes de poder eliminar el rol.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={roleToDelete?.userCount ? roleToDelete.userCount > 0 : false}
            >
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
