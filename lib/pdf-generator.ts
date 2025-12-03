import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

type ReportData = {
  id: string
  period: string
  month: number
  year: number
  supportTypes: string[]
  totalHours: number
  observations: string | null
  client: {
    name: string
  }
  project: {
    name: string
  }
  consultant: {
    name: string
  }
  activities: Array<{
    day: number | null
    description: string
    contactName: string
    startTime: string | null
    endTime: string | null
    hours: number
    status: string
  }>
}

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
]

const SUPPORT_TYPE_LABELS: Record<string, string> = {
  EN_SITIO: "En Sitio",
  EN_TERP: "En TERP",
  REMOTO: "Remoto",
  TEL_EMAIL: "Tel/Email"
}

export type GeneratedPDF = {
  buffer: Buffer
  fileName: string
}

/**
 * Generates a PDF report in memory and returns it as a Buffer.
 * Does not save to filesystem - compatible with serverless environments like Vercel.
 */
export async function generateReportPDF(report: ReportData): Promise<GeneratedPDF> {
  // Get month name for PDF content
  const monthName = MONTH_NAMES[report.month - 1]

  // Generate filename using first 3 letters of client name in uppercase
  // Format: [ABC] [Month] [Year].pdf (e.g., "TER 10 2025.pdf")
  const clientPrefix = report.client.name.substring(0, 3).toUpperCase()
  const fileName = `${clientPrefix} ${report.month} ${report.year}.pdf`

  // Create PDF document
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  })

  // Try to add logo from public folder
  try {
    const logoUrl = `${process.env.AUTH_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000'}/logo.png`
    const response = await fetch(logoUrl)
    if (response.ok) {
      const arrayBuffer = await response.arrayBuffer()
      const base64 = Buffer.from(arrayBuffer).toString('base64')
      const logoBase64 = `data:image/png;base64,${base64}`
      // Logo is square, place it at top left with 30x30mm size
      doc.addImage(logoBase64, "PNG", 15, 8, 30, 30)
    }
  } catch (error) {
    console.log("Could not add logo to PDF:", error)
  }

  // Header
  doc.setFontSize(18)
  doc.setFont("helvetica", "bold")
  doc.text("REGISTRO DE ACTIVIDADES", doc.internal.pageSize.getWidth() / 2, 20, { align: "center" })

  doc.setFontSize(14)
  doc.text(`${monthName.toUpperCase()} ${report.year}`, doc.internal.pageSize.getWidth() / 2, 30, { align: "center" })

  // Client and Project Information
  let yPos = 45
  doc.setFontSize(10)
  doc.setFont("helvetica", "bold")
  doc.text("Cliente:", 15, yPos)
  doc.setFont("helvetica", "normal")
  doc.text(report.client.name, 40, yPos)

  doc.setFont("helvetica", "bold")
  doc.text("Proyecto:", 110, yPos)
  doc.setFont("helvetica", "normal")
  doc.text(report.project.name, 135, yPos)

  yPos += 7
  doc.setFont("helvetica", "bold")
  doc.text("Consultor:", 15, yPos)
  doc.setFont("helvetica", "normal")
  doc.text(report.consultant.name, 40, yPos)

  // Support Types
  yPos += 7
  doc.setFont("helvetica", "bold")
  doc.text("Tipo de Soporte:", 15, yPos)
  doc.setFont("helvetica", "normal")
  const supportTypesText = report.supportTypes.map(t => SUPPORT_TYPE_LABELS[t] || t).join(", ")
  doc.text(supportTypesText, 50, yPos)

  yPos += 10

  // Activities Table
  const tableData = report.activities.map(activity => [
    activity.day?.toString() || "-",
    activity.description,
    activity.contactName,
    activity.startTime || "-",
    activity.endTime || "-",
    activity.hours.toFixed(2),
    activity.status === "COMPLETADO" ? "Completado" : "En Proceso",
  ])

  autoTable(doc, {
    startY: yPos,
    head: [["Día", "Descripción", "Contacto", "Inicio", "Fin", "Horas", "Estado"]],
    body: tableData,
    theme: "grid",
    styles: {
      fontSize: 9,
      cellPadding: 3,
    },
    headStyles: {
      fillColor: [66, 139, 202],
      textColor: 255,
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 15, halign: "center" }, // Day
      1: { cellWidth: 65 }, // Description
      2: { cellWidth: 30, halign: "center" }, // Contact
      3: { cellWidth: 20, halign: "center" }, // Start
      4: { cellWidth: 20, halign: "center" }, // End
      5: { cellWidth: 20, halign: "center" }, // Hours
      6: { cellWidth: 25, halign: "center" }, // Status
    },
    margin: { left: 15, right: 15 },
  })

  // Total Hours
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  yPos = (doc as any).lastAutoTable.finalY + 10
  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.text(`Total de Horas: ${report.totalHours.toFixed(2)}`, 15, yPos)

  // Observations
  if (report.observations) {
    yPos += 10
    doc.setFontSize(10)
    doc.setFont("helvetica", "bold")
    doc.text("Observaciones:", 15, yPos)
    yPos += 5
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    const splitObservations = doc.splitTextToSize(report.observations, 180)
    doc.text(splitObservations, 15, yPos)
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight()
  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")
  doc.text(
    `Generado el ${new Date().toLocaleDateString("es-ES")}`,
    doc.internal.pageSize.getWidth() / 2,
    pageHeight - 10,
    { align: "center" }
  )

  // Get PDF as ArrayBuffer and convert to Buffer
  const arrayBuffer = doc.output("arraybuffer")
  const buffer = Buffer.from(arrayBuffer)

  return { buffer, fileName }
}
