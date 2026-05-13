"use client"

import { useState } from "react"
import { format, formatDistanceToNow } from "date-fns"
import { es } from "date-fns/locale"
import { ChevronDown, ChevronRight } from "lucide-react"
import type { ReportAuditAction } from "@prisma/client"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export type AuditEntry = {
  id: string
  reportId: string
  userId: string
  action: ReportAuditAction
  payload: {
    before: Record<string, unknown> | null
    after: Record<string, unknown> | null
    metadata: Record<string, unknown>
  }
  createdAt: string
  user: { id: string; name: string; email: string }
}

const ACTION_LABELS: Record<ReportAuditAction, string> = {
  CREATED: "Creado",
  RESTORED: "Restaurado",
  UPDATED: "Editado",
  PERIOD_CHANGED: "Cambio de fecha",
  PUBLISHED: "Publicado",
  UNPUBLISHED: "Despublicado",
  SOFT_DELETED: "Eliminado",
}

const ACTION_VARIANTS: Record<
  ReportAuditAction,
  "default" | "success" | "warning" | "error" | "info" | "purple"
> = {
  CREATED: "info",
  RESTORED: "info",
  UPDATED: "default",
  PERIOD_CHANGED: "warning",
  PUBLISHED: "success",
  UNPUBLISHED: "warning",
  SOFT_DELETED: "error",
}

// Field display names — keeps the diff readable even when payload keys are
// raw column names ("supportTypes" → "Tipos de soporte").
const FIELD_LABELS: Record<string, string> = {
  status: "Estado",
  publishedAt: "Fecha de publicación",
  deletedAt: "Fecha de eliminación",
  month: "Mes",
  year: "Año",
  period: "Período",
  supportTypes: "Tipos de soporte",
  observations: "Observaciones",
  clientId: "Cliente",
  projectId: "Proyecto",
  consultantId: "Consultor",
  originalDeletedAt: "Fecha original de eliminación",
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—"
  if (Array.isArray(value)) return value.length === 0 ? "[]" : value.join(", ")
  if (typeof value === "object") return JSON.stringify(value)
  if (typeof value === "string") {
    // ISO-ish timestamps render nicely
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      try {
        return format(new Date(value), "Pp", { locale: es })
      } catch {
        return value
      }
    }
    return value
  }
  return String(value)
}

function DiffRow({
  label,
  before,
  after,
}: {
  label: string
  before: unknown
  after: unknown
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr_1fr] gap-2 sm:gap-3 text-sm py-1.5 border-b border-border/40 last:border-b-0">
      <div className="font-medium text-muted-foreground">{label}</div>
      <div className="text-muted-foreground">
        <span className="block text-[10px] uppercase tracking-wide sm:hidden">Antes</span>
        <span className="break-words line-through decoration-muted-foreground/40">{formatValue(before)}</span>
      </div>
      <div>
        <span className="block text-[10px] uppercase tracking-wide sm:hidden">Después</span>
        <span className="break-words">{formatValue(after)}</span>
      </div>
    </div>
  )
}

function DiffSection({ entry }: { entry: AuditEntry }) {
  const before = entry.payload.before ?? {}
  const after = entry.payload.after ?? {}
  const metadata = entry.payload.metadata ?? {}

  // Union of keys actually present in before/after so we render every changed
  // field exactly once. Field order matches insertion (Object.keys preserves it).
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
  const metadataKeys = Object.keys(metadata).filter((k) => metadata[k] !== undefined && metadata[k] !== null)

  if (keys.length === 0 && metadataKeys.length === 0) {
    return <p className="text-sm text-muted-foreground italic">Sin detalles adicionales.</p>
  }

  return (
    <div className="space-y-3">
      {keys.length > 0 && (
        <div>
          <div className="hidden sm:grid grid-cols-[140px_1fr_1fr] gap-3 text-xs uppercase tracking-wide text-muted-foreground border-b border-border pb-1 mb-1">
            <div>Campo</div>
            <div>Antes</div>
            <div>Después</div>
          </div>
          {keys.map((k) => (
            <DiffRow key={k} label={fieldLabel(k)} before={(before as Record<string, unknown>)[k]} after={(after as Record<string, unknown>)[k]} />
          ))}
        </div>
      )}
      {metadataKeys.length > 0 && (
        <div className="pt-2 border-t border-border/40">
          <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Metadata</p>
          <div className="space-y-1">
            {metadataKeys.map((k) => (
              <div key={k} className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 sm:gap-3 text-sm">
                <div className="font-medium text-muted-foreground">{fieldLabel(k)}</div>
                <div className="break-words">{formatValue((metadata as Record<string, unknown>)[k])}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  const [open, setOpen] = useState(false)
  const created = new Date(entry.createdAt)
  const relative = formatDistanceToNow(created, { addSuffix: true, locale: es })
  const absolute = format(created, "PPpp", { locale: es })

  return (
    <li className="border border-border rounded-lg bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-start gap-3 p-4 text-left hover:bg-accent/40 transition-colors"
        aria-expanded={open}
      >
        <Avatar className="h-9 w-9 shrink-0">
          <AvatarFallback className="text-xs">{initials(entry.user.name)}</AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium truncate">{entry.user.name}</span>
            <Badge variant={ACTION_VARIANTS[entry.action]}>{ACTION_LABELS[entry.action]}</Badge>
          </div>
          <div className="mt-0.5">
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-xs text-muted-foreground cursor-help">{relative}</span>
                </TooltipTrigger>
                <TooltipContent>
                  <span className="text-xs">{absolute}</span>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 mt-1 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 mt-1 text-muted-foreground" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border bg-muted/20">
          <DiffSection entry={entry} />
        </div>
      )}
    </li>
  )
}

export function AuditTimeline({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Sin entradas en el historial todavía.
      </p>
    )
  }

  // Display newest first. The endpoint returns oldest → newest; flipping here
  // lets server-side queries stay index-friendly.
  const sorted = [...entries].reverse()

  return (
    <ul className="space-y-2">
      {sorted.map((entry) => (
        <AuditRow key={entry.id} entry={entry} />
      ))}
    </ul>
  )
}
