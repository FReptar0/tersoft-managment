"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"

type Client = { id: string; name: string; type: string; contacts: any[] }
type Project = { id: string; name: string; clientId: string }

export default function NewReportPage() {
  const router = useRouter()
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([])
  const [formData, setFormData] = useState({
    clientId: "",
    projectId: "",
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    supportTypes: [] as string[],
  })

  useEffect(() => {
    fetch("/api/clients").then(r => r.json()).then(setClients)
    fetch("/api/projects").then(r => r.json()).then(setProjects)
  }, [])

  useEffect(() => {
    if (formData.clientId) {
      setFilteredProjects(projects.filter(p => p.clientId === formData.clientId))
    }
  }, [formData.clientId, projects])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate that company clients have at least one contact
    const selectedClient = clients.find(c => c.id === formData.clientId)
    if (selectedClient?.type === "COMPANY" && (!selectedClient.contacts || selectedClient.contacts.length === 0)) {
      toast.error("No se puede crear el reporte", {
        description: "Esta empresa no tiene contactos. Por favor agrega al menos un contacto antes de crear un reporte."
      })
      return
    }

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        const report = await response.json()
        toast.success("¡Reporte creado exitosamente!")
        router.push(`/dashboard/reports/${report.id}`)
      } else {
        const error = await response.json()
        toast.error(error.error || "Error al crear el reporte")
      }
    } catch (error) {
      console.error("Error creating report:", error)
      toast.error("Ocurrió un error al crear el reporte")
    }
  }

  const toggleSupportType = (type: string) => {
    setFormData(prev => ({
      ...prev,
      supportTypes: prev.supportTypes.includes(type)
        ? prev.supportTypes.filter(t => t !== type)
        : [...prev.supportTypes, type]
    }))
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/reports">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">Nuevo Reporte Mensual</h1>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Detalles del Reporte</CardTitle>
          <CardDescription>Crear un nuevo reporte mensual de actividades</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Cliente</Label>
                <Select value={formData.clientId} onValueChange={(value) => setFormData({ ...formData, clientId: value, projectId: "" })} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar cliente" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map(c => {
                      const isCompanyWithoutContacts = c.type === "COMPANY" && c.contacts.length === 0
                      return (
                        <SelectItem
                          key={c.id}
                          value={c.id}
                          disabled={isCompanyWithoutContacts}
                        >
                          {c.name}
                          {isCompanyWithoutContacts && " (Sin contactos - agregar contacto primero)"}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Proyecto</Label>
                <Select value={formData.projectId} onValueChange={(value) => setFormData({ ...formData, projectId: value })} required disabled={!formData.clientId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar proyecto" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredProjects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Mes</Label>
                <Select value={formData.month.toString()} onValueChange={(value) => setFormData({ ...formData, month: parseInt(value) })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"].map((m, i) => (
                      <SelectItem key={i} value={(i + 1).toString()}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Año</Label>
                <Input type="number" value={formData.year} onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) })} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Tipos de Soporte</Label>
              <div className="flex flex-wrap gap-2">
                {["EN_SITIO", "EN_TERP", "REMOTO", "TEL_EMAIL"].map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleSupportType(type)}
                    className={`px-3 py-1 rounded-full text-sm ${formData.supportTypes.includes(type) ? "bg-blue-600 text-white dark:bg-blue-500" : "bg-accent text-foreground border"}`}
                  >
                    {type.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>
            <Button type="submit">Crear Reporte</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
