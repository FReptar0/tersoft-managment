"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Breadcrumb } from "@/components/breadcrumb"
import { LoadingSpinner } from "@/components/loading-spinner"
import { ArrowLeft, Shield, Save, Loader2, Lock, Users, AlertCircle, Mail } from "lucide-react"
import { sileo } from "sileo"
import { usePermissions } from "@/lib/hooks/use-permissions"
import { cn } from "@/lib/utils"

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
  permissions: Record<string, string>
}

type PermissionModule = {
  module: string
  label: string
  actions: Array<{
    action: string
    label: string
    description: string
    permissionId: string
  }>
}

type PermissionsData = {
  modules: PermissionModule[]
  scopes: Array<{
    value: string
    label: string
    description: string
  }>
}

export default function RoleDetailPage() {
  const params = useParams()
  const router = useRouter()
  const roleId = params.id as string
  const { can, roleLevel } = usePermissions()

  const [role, setRole] = useState<Role | null>(null)
  const [permissionsData, setPermissionsData] = useState<PermissionsData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [error, setError] = useState("")

  // Local permission state for editing
  const [localPermissions, setLocalPermissions] = useState<Record<string, string>>({})

  // Edit dialog state
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editFormData, setEditFormData] = useState({
    name: "",
    description: "",
    level: 0,
    receivesWeeklySummary: false,
  })
  const [isEditSubmitting, setIsEditSubmitting] = useState(false)

  const canManage = role ? roleLevel > role.level : false

  const fetchRole = async () => {
    try {
      const response = await fetch(`/api/roles/${roleId}`)
      if (!response.ok) {
        if (response.status === 404) {
          setError("Rol no encontrado")
        } else {
          setError("Error al cargar el rol")
        }
        return
      }
      const data = await response.json()
      setRole(data)
      setLocalPermissions(data.permissions || {})
      setEditFormData({
        name: data.name,
        description: data.description || "",
        level: data.level,
        receivesWeeklySummary: data.receivesWeeklySummary || false,
      })
    } catch (error) {
      console.error("Error fetching role:", error)
      setError("Error al cargar el rol")
    }
  }

  const fetchPermissions = async () => {
    try {
      const response = await fetch("/api/permissions")
      if (response.ok) {
        const data = await response.json()
        setPermissionsData(data)
      }
    } catch (error) {
      console.error("Error fetching permissions:", error)
    }
  }

  useEffect(() => {
    Promise.all([fetchRole(), fetchPermissions()]).finally(() => setIsLoading(false))
  }, [roleId])

  // Warn user before leaving page with unsaved permission changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasChanges) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [hasChanges])

  const handlePermissionChange = (module: string, action: string, scope: string) => {
    const key = `${module}:${action}`
    setLocalPermissions((prev) => ({
      ...prev,
      [key]: scope,
    }))
    setHasChanges(true)
  }

  const handleSavePermissions = async () => {
    setIsSaving(true)
    try {
      const response = await fetch(`/api/roles/${roleId}/permissions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: localPermissions }),
      })

      if (response.ok) {
        sileo.success({ title: "Permisos guardados exitosamente" })
        setHasChanges(false)
        // Refresh role data
        await fetchRole()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al guardar permisos" })
      }
    } catch (error) {
      console.error("Error saving permissions:", error)
      sileo.error({ title: "Error al guardar permisos" })
    } finally {
      setIsSaving(false)
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsEditSubmitting(true)

    try {
      const response = await fetch(`/api/roles/${roleId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editFormData),
      })

      if (response.ok) {
        sileo.success({ title: "Rol actualizado exitosamente" })
        setIsEditDialogOpen(false)
        await fetchRole()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al actualizar rol" })
      }
    } catch (error) {
      console.error("Error updating role:", error)
      sileo.error({ title: "Error al actualizar rol" })
    } finally {
      setIsEditSubmitting(false)
    }
  }

  const getScopeColor = (scope: string) => {
    switch (scope) {
      case "ALL":
        return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-300 dark:border-green-700"
      case "OWN":
        return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-300 dark:border-yellow-700"
      case "NONE":
      default:
        return "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400 border-gray-300 dark:border-gray-600"
    }
  }

  if (isLoading) {
    return <LoadingSpinner message="Cargando rol..." />
  }

  if (error || !role) {
    return (
      <div className="text-center py-8">
        <p className="text-destructive mb-4">{error || "Rol no encontrado"}</p>
        <Link href="/dashboard/roles">
          <Button variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a Roles
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb
        items={[
          { label: "Roles", href: "/dashboard/roles" },
          { label: role.name },
        ]}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
        <div className="flex items-start gap-4">
          <Link href="/dashboard/roles">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-md">
                <Shield className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                  {role.name}
                  {role.isSystemRole && (
                    <span title="Rol del sistema"><Lock className="h-4 w-4 text-muted-foreground" /></span>
                  )}
                </h1>
                <p className="text-muted-foreground">{role.slug}</p>
              </div>
            </div>
            {role.description && (
              <p className="text-muted-foreground mt-2">{role.description}</p>
            )}
            <div className="flex items-center flex-wrap gap-3 mt-2">
              <Badge variant={role.level >= 80 ? "error" : role.level >= 60 ? "purple" : "info"}>
                Nivel {role.level}
              </Badge>
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <Users className="h-4 w-4" />
                {role.userCount} usuarios
              </div>
              {role.isSystemRole && <Badge variant="default">Sistema</Badge>}
              {role.isClientRole && <Badge variant="info">Cliente</Badge>}
              {role.receivesWeeklySummary && (
                <div className="flex items-center gap-1 text-sm text-green-600">
                  <Mail className="h-4 w-4" />
                  Recibe resumen semanal
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          {canManage && (
            <Button variant="outline" onClick={() => setIsEditDialogOpen(true)}>
              Editar Rol
            </Button>
          )}
          {canManage && hasChanges && (
            <Button onClick={handleSavePermissions} disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Guardar Permisos
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Read-only notice */}
      {!canManage && (
        <Card className="border-yellow-300 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/20">
          <CardContent className="flex items-center gap-3 py-4">
            <AlertCircle className="h-5 w-5 text-yellow-600 dark:text-yellow-500" />
            <p className="text-sm text-yellow-800 dark:text-yellow-300">
              No puedes modificar este rol porque su nivel ({role.level}) es igual o superior al tuyo ({roleLevel}).
            </p>
          </CardContent>
        </Card>
      )}

      {/* Unsaved changes notice */}
      {hasChanges && (
        <Card className="border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/20">
          <CardContent className="flex items-center justify-between py-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-500" />
              <p className="text-sm text-blue-800 dark:text-blue-300">
                Tienes cambios sin guardar en los permisos.
              </p>
            </div>
            <Button size="sm" onClick={handleSavePermissions} disabled={isSaving}>
              {isSaving ? "Guardando..." : "Guardar Ahora"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Permission Matrix */}
      {permissionsData && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Matriz de Permisos</h2>
            <p className="text-sm text-muted-foreground">
              Configura qué acciones puede realizar este rol en cada módulo.
            </p>
          </div>

          <div className="grid gap-4">
            {permissionsData.modules.map((module) => (
              <Card key={module.module}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">{module.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {module.actions.map((action) => {
                      const key = `${module.module}:${action.action}`
                      const currentScope = localPermissions[key] || "NONE"

                      return (
                        <div
                          key={key}
                          className={cn(
                            "p-3 rounded-lg border transition-colors",
                            getScopeColor(currentScope)
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-sm truncate" title={action.description}>
                                {action.label}
                              </div>
                            </div>
                            <Select
                              value={currentScope}
                              onValueChange={(value) =>
                                handlePermissionChange(module.module, action.action, value)
                              }
                              disabled={!canManage}
                            >
                              <SelectTrigger className="w-24 h-8 text-xs" aria-label={`Permiso: ${action.label}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {permissionsData.scopes.map((scope) => (
                                  <SelectItem key={scope.value} value={scope.value}>
                                    <div className="flex items-center gap-2">
                                      <div
                                        className={cn(
                                          "w-2 h-2 rounded-full",
                                          scope.value === "ALL" && "bg-green-500",
                                          scope.value === "OWN" && "bg-yellow-500",
                                          scope.value === "NONE" && "bg-gray-400"
                                        )}
                                      />
                                      {scope.label}
                                    </div>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Legend */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Leyenda de Alcances</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-4">
                {permissionsData.scopes.map((scope) => (
                  <div key={scope.value} className="flex items-center gap-2">
                    <div
                      className={cn(
                        "w-4 h-4 rounded border",
                        scope.value === "ALL" && "bg-green-100 border-green-300 dark:bg-green-900/30 dark:border-green-700",
                        scope.value === "OWN" && "bg-yellow-100 border-yellow-300 dark:bg-yellow-900/30 dark:border-yellow-700",
                        scope.value === "NONE" && "bg-gray-100 border-gray-300 dark:bg-gray-800 dark:border-gray-600"
                      )}
                    />
                    <div>
                      <span className="font-medium text-sm">{scope.label}</span>
                      <span className="text-muted-foreground text-sm ml-1">- {scope.description}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Edit Role Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle>Editar Rol</DialogTitle>
              <DialogDescription>
                Actualizar la información básica del rol.
                {role.isSystemRole && " El identificador (slug) no puede modificarse en roles del sistema."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Nombre del Rol *</Label>
                <Input
                  id="edit-name"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Descripción</Label>
                <Textarea
                  id="edit-description"
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                  rows={2}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-level">Nivel de Jerarquía (0-{roleLevel - 1})</Label>
                <Input
                  id="edit-level"
                  type="number"
                  min={0}
                  max={roleLevel - 1}
                  value={editFormData.level}
                  onChange={(e) => setEditFormData({ ...editFormData, level: parseInt(e.target.value) || 0 })}
                />
                <p className="text-xs text-muted-foreground">
                  Tu nivel actual es {roleLevel}. No puedes establecer un nivel igual o superior.
                </p>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="edit-weekly-summary" className="text-base font-medium">
                    Resumen Semanal
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Los usuarios con este rol recibirán el resumen ejecutivo semanal por email.
                  </p>
                </div>
                <Switch
                  id="edit-weekly-summary"
                  checked={editFormData.receivesWeeklySummary}
                  onCheckedChange={(checked) => setEditFormData({ ...editFormData, receivesWeeklySummary: checked })}
                />
              </div>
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
    </div>
  )
}
