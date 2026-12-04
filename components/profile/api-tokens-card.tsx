"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { sileo } from "sileo"
import { Copy, KeyRound, Loader2 } from "lucide-react"
import { FormError } from "@/components/form-error"
import { cn } from "@/lib/utils"

type ApiToken = {
  id: string
  name: string
  prefix: string
  lastUsedAt: string | null
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
}

const EXPIRY_OPTIONS = [
  { value: "30", label: "30 días" },
  { value: "90", label: "90 días" },
  { value: "365", label: "1 año" },
  { value: "never", label: "Sin vencimiento" },
]

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("es-ES", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—"

function tokenStatus(token: ApiToken): { label: string; variant: "success" | "error" | "warning" } {
  if (token.revokedAt) return { label: "Revocado", variant: "error" }
  if (token.expiresAt && new Date(token.expiresAt) <= new Date()) return { label: "Vencido", variant: "warning" }
  return { label: "Activo", variant: "success" }
}

export function ApiTokensCard() {
  const [tokens, setTokens] = useState<ApiToken[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [name, setName] = useState("")
  const [nameError, setNameError] = useState("")
  const [expiry, setExpiry] = useState("90")
  const [newToken, setNewToken] = useState<string | null>(null)
  const [tokenToRevoke, setTokenToRevoke] = useState<ApiToken | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)

  const fetchTokens = async () => {
    try {
      const response = await fetch("/api/profile/api-tokens")
      if (response.ok) {
        setTokens(await response.json())
      } else {
        sileo.error({ title: "Error al cargar los tokens de API" })
      }
    } catch (error) {
      console.error("Error fetching API tokens:", error)
      sileo.error({ title: "Error al cargar los tokens de API" })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchTokens()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setNameError("El nombre es obligatorio")
      return
    }

    setIsCreating(true)
    try {
      const response = await fetch("/api/profile/api-tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          expiresInDays: expiry === "never" ? null : Number(expiry),
        }),
      })
      const data = await response.json()
      if (response.ok) {
        setNewToken(data.token)
        setName("")
        setTokens((prev) => [data.apiToken, ...prev])
        sileo.success({ title: "Token creado" })
      } else {
        sileo.error({ title: data.error || "Error al crear el token" })
      }
    } catch (error) {
      console.error("Error creating API token:", error)
      sileo.error({ title: "Ocurrió un error al crear el token" })
    } finally {
      setIsCreating(false)
    }
  }

  const handleCopy = async () => {
    if (!newToken) return
    try {
      await navigator.clipboard.writeText(newToken)
      sileo.success({ title: "Token copiado" })
    } catch {
      sileo.error({ title: "No se pudo copiar; selecciónalo y cópialo a mano" })
    }
  }

  const handleRevoke = async () => {
    if (!tokenToRevoke) return
    setIsRevoking(true)
    try {
      const response = await fetch(`/api/profile/api-tokens/${tokenToRevoke.id}`, { method: "DELETE" })
      if (response.ok) {
        const updated: ApiToken = await response.json()
        setTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
        sileo.success({ title: "Token revocado" })
      } else {
        const data = await response.json()
        sileo.error({ title: data.error || "Error al revocar el token" })
      }
    } catch (error) {
      console.error("Error revoking API token:", error)
      sileo.error({ title: "Ocurrió un error al revocar el token" })
    } finally {
      setIsRevoking(false)
      setTokenToRevoke(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          Tokens de API
        </CardTitle>
        <CardDescription>
          Permiten que un bot use la API en tu nombre con tus mismos permisos
          (cabecera <code>Authorization: Bearer &lt;token&gt;</code>).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {newToken && (
          <Alert variant="warning">
            <AlertTitle>Copia tu token ahora</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>No se volverá a mostrar. Guárdalo en un lugar seguro.</p>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={newToken}
                  data-testid="new-api-token"
                  className="font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button type="button" variant="outline" size="icon" onClick={handleCopy} aria-label="Copiar token">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setNewToken(null)}>
                Ya lo guardé
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-[1fr_180px_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="apiTokenName">Nombre *</Label>
            <Input
              id="apiTokenName"
              placeholder="p. ej. Bot de reportes"
              value={name}
              maxLength={100}
              onChange={(e) => {
                setName(e.target.value)
                if (nameError) setNameError("")
              }}
              onBlur={() => setNameError(name.trim() ? "" : nameError)}
              className={cn(nameError && "border-destructive")}
            />
            <FormError message={nameError} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="apiTokenExpiry">Vencimiento</Label>
            <Select value={expiry} onValueChange={setExpiry}>
              <SelectTrigger id="apiTokenExpiry">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPIRY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={isCreating}>
            {isCreating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creando...
              </>
            ) : (
              "Crear token"
            )}
          </Button>
        </form>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando tokens...</p>
        ) : tokens.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no tienes tokens de API.</p>
        ) : (
          <ul className="divide-y rounded-md border" data-testid="api-token-list">
            {tokens.map((token) => {
              const status = tokenStatus(token)
              return (
                <li key={token.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium truncate" title={token.name}>{token.name}</span>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <code>{token.prefix}…</code> · Creado {formatDate(token.createdAt)} · Último uso{" "}
                      {formatDate(token.lastUsedAt)} · Vence {token.expiresAt ? formatDate(token.expiresAt) : "nunca"}
                    </p>
                  </div>
                  {!token.revokedAt && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setTokenToRevoke(token)}
                    >
                      Revocar
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>

      <AlertDialog open={!!tokenToRevoke} onOpenChange={(open) => !open && setTokenToRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Revocar el token “{tokenToRevoke?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Cualquier bot que lo use dejará de tener acceso de inmediato. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRevoking}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevoke} disabled={isRevoking}>
              {isRevoking ? "Revocando..." : "Revocar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
