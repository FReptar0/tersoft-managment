"use client"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { sileo } from "sileo"
import { Upload, FileText, Loader2, CheckCircle, AlertCircle, Download } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"

type WBSImportDialogProps = {
  projectId: string
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

export function WBSImportDialog({
  projectId,
  isOpen,
  onClose,
  onSuccess,
}: WBSImportDialogProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [csvContent, setCsvContent] = useState<string>("")
  const [importResult, setImportResult] = useState<{
    success: boolean
    summary?: {
      total: number
      rootTasks: number
      subtasks: number
    }
    errors?: string[]
  } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (!selectedFile) return

    if (!selectedFile.name.endsWith(".csv")) {
      sileo.error({ title: "Por favor, selecciona un archivo CSV válido" })
      return
    }

    setFile(selectedFile)
    setImportResult(null)

    // Read file content
    const reader = new FileReader()
    reader.onload = (event) => {
      const content = event.target?.result as string
      setCsvContent(content)
    }
    reader.onerror = () => {
      sileo.error({ title: "Error al leer el archivo" })
    }
    reader.readAsText(selectedFile)
  }

  const handleImport = async () => {
    if (!csvContent) {
      sileo.error({ title: "Por favor, selecciona un archivo CSV válido" })
      return
    }

    setIsLoading(true)
    setImportResult(null)

    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvContent }),
      })

      const data = await response.json()

      if (!response.ok) {
        setImportResult({
          success: false,
          errors: data.errors || [data.error || "Error al importar tareas"],
        })
        sileo.error({ title: "Error en la importación. Por favor, revisa los errores abajo." })
        return
      }

      setImportResult({
        success: true,
        summary: data.summary,
      })

      sileo.success({ title: `Se importaron correctamente ${data.summary.total} tareas` })

      // Wait a bit to show success, then close and refresh
      setTimeout(() => {
        onSuccess()
        onClose()
        resetDialog()
      }, 2000)
    } catch (error) {
      console.error("Error importing WBS:", error)
      setImportResult({
        success: false,
        errors: [error instanceof Error ? error.message : "Ocurrió un error desconocido"],
      })
      sileo.error({ title: "Error al importar el archivo WBS" })
    } finally {
      setIsLoading(false)
    }
  }

  const resetDialog = () => {
    setFile(null)
    setCsvContent("")
    setImportResult(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const handleClose = () => {
    if (!isLoading) {
      resetDialog()
      onClose()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar WBS desde CSV</DialogTitle>
          <DialogDescription>
            Sube un archivo CSV con las columnas: Code, Name, Description
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* File Upload Area */}
          <div className="border-2 border-dashed rounded-lg p-8 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Upload className="h-6 w-6 text-primary" />
            </div>

            {file ? (
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <span className="font-medium">{file.name}</span>
                  <Badge variant="default">{(file.size / 1024).toFixed(2)} KB</Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Elegir otro archivo CSV
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  Haz clic para buscar o arrastra y suelta tu archivo CSV aquí
                </p>
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Seleccionar archivo CSV
                </Button>
              </>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          {/* CSV Format Instructions */}
          <Alert>
            <AlertDescription className="text-sm">
              <strong>Formato CSV:</strong>
              <ul className="mt-2 space-y-1 list-disc list-inside">
                <li>Columna 1: Code - Código WBS (ej: 1.1, 1.1.1, 1.1.2)</li>
                <li>Columna 2: Name - Nombre de la tarea</li>
                <li>Columna 3: Description - Descripción (opcional)</li>
              </ul>
              <p className="mt-2 text-muted-foreground">
                La estructura jerárquica se detectará automáticamente a partir de los códigos.
              </p>

              {/* Download Template Links */}
              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                <Link
                  href="/templates/wbs-template.csv"
                  download="plantilla-wbs.csv"
                  className="inline-flex"
                >
                  <Button variant="outline" size="sm" className="w-full sm:w-auto">
                    <Download className="mr-2 h-4 w-4" />
                    Descargar Plantilla
                  </Button>
                </Link>
                <Link
                  href="/templates/wbs-test-example.csv"
                  download="ejemplo-wbs-completo.csv"
                  className="inline-flex"
                >
                  <Button variant="outline" size="sm" className="w-full sm:w-auto">
                    <FileText className="mr-2 h-4 w-4" />
                    Ejemplo Completo
                  </Button>
                </Link>
              </div>
            </AlertDescription>
          </Alert>

          {/* Import Result */}
          {importResult && (
            <Alert variant={importResult.success ? "default" : "destructive"}>
              <div className="flex items-start gap-2">
                {importResult.success ? (
                  <CheckCircle className="h-5 w-5 text-green-600" />
                ) : (
                  <AlertCircle className="h-5 w-5" />
                )}
                <div className="flex-1 space-y-2">
                  {importResult.success && importResult.summary ? (
                    <>
                      <h4 className="font-semibold">Import Successful!</h4>
                      <ul className="text-sm space-y-1">
                        <li>Total tareas importadas: {importResult.summary.total}</li>
                        <li>Tareas raíz: {importResult.summary.rootTasks}</li>
                        <li>Subtareas: {importResult.summary.subtasks}</li>
                      </ul>
                    </>
                  ) : (
                    <>
                      <h4 className="font-semibold">Importación fallida</h4>
                      <ul className="text-sm space-y-1 list-disc list-inside">
                        {importResult.errors?.map((error, index) => (
                          <li key={index}>{error}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </div>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isLoading}
          >
            {importResult?.success ? "Cerrar" : "Cancelar"}
          </Button>
          {!importResult?.success && (
            <Button onClick={handleImport} disabled={!file || isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Importando...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Importar Tareas
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
