import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import { convert } from "html-to-text"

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

// Professional color palette - Clean and formal
const COLORS = {
  primary: [0, 51, 102] as [number, number, number],       // Navy blue
  secondary: [100, 100, 100] as [number, number, number],  // Medium gray
  accent: [0, 102, 153] as [number, number, number],       // Corporate blue
  lightGray: [248, 248, 248] as [number, number, number],  // Light background
  mediumGray: [200, 200, 200] as [number, number, number], // Border gray
  darkText: [51, 51, 51] as [number, number, number],      // Dark text
  white: [255, 255, 255] as [number, number, number],
}

// Company information
const COMPANY_INFO = {
  address: "Av. Cuauhtémoc # 593",
  colony: "Col. Narvarte Poniente",
  postalCode: "C.P. 03020",
  phone: "Tel. 5639 5440",
  delegation: "Del. Benito Juárez",
  website: "www.tersoft.mx",
}

export type GeneratedPDF = {
  buffer: Buffer
  fileName: string
}

/**
 * Generates a professional PDF report in memory and returns it as a Buffer.
 * Does not save to filesystem - compatible with serverless environments like Vercel.
 */
export async function generateReportPDF(report: ReportData): Promise<GeneratedPDF> {
  const monthName = MONTH_NAMES[report.month - 1]
  const clientPrefix = report.client.name.substring(0, 3).toUpperCase()
  const fileName = `${clientPrefix} ${report.month} ${report.year}.pdf`

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 15

  // ===== HEADER SECTION (Clean white background) =====
  // Try to add logo
  try {
    const logoUrl = `${process.env.AUTH_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000'}/logo.png`
    const response = await fetch(logoUrl)
    if (response.ok) {
      const arrayBuffer = await response.arrayBuffer()
      const base64 = Buffer.from(arrayBuffer).toString('base64')
      const logoBase64 = `data:image/png;base64,${base64}`
      doc.addImage(logoBase64, "PNG", margin, 10, 35, 35)
    }
  } catch (error) {
    console.log("Could not add logo to PDF:", error)
  }

  // Company info (right side of header)
  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")
  doc.text(COMPANY_INFO.address, pageWidth - margin, 12, { align: "right" })
  doc.text(COMPANY_INFO.colony, pageWidth - margin, 17, { align: "right" })
  doc.text(`${COMPANY_INFO.postalCode}  ${COMPANY_INFO.phone}`, pageWidth - margin, 22, { align: "right" })
  doc.text(COMPANY_INFO.delegation, pageWidth - margin, 27, { align: "right" })
  doc.setTextColor(...COLORS.accent)
  doc.setFont("helvetica", "bold")
  doc.text(COMPANY_INFO.website, pageWidth - margin, 32, { align: "right" })

  // Horizontal line separator
  doc.setDrawColor(...COLORS.primary)
  doc.setLineWidth(0.8)
  doc.line(margin, 48, pageWidth - margin, 48)

  // Document title
  doc.setTextColor(...COLORS.primary)
  doc.setFontSize(16)
  doc.setFont("helvetica", "bold")
  doc.text("REGISTRO DE ACTIVIDADES", pageWidth / 2, 58, { align: "center" })

  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(12)
  doc.setFont("helvetica", "normal")
  doc.text(`${monthName} ${report.year}`, pageWidth / 2, 65, { align: "center" })

  // ===== INFO SECTION =====
  let yPos = 75

  // Draw info box
  doc.setDrawColor(...COLORS.mediumGray)
  doc.setLineWidth(0.3)
  doc.roundedRect(margin, yPos, pageWidth - (margin * 2), 28, 2, 2, "S")

  // Info content - First row
  yPos += 8
  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(8)
  doc.setFont("helvetica", "bold")
  doc.text("CLIENTE:", margin + 5, yPos)
  doc.text("PROYECTO:", pageWidth / 2, yPos)

  doc.setTextColor(...COLORS.darkText)
  doc.setFontSize(10)
  doc.setFont("helvetica", "normal")
  doc.text(report.client.name, margin + 25, yPos)
  doc.text(report.project.name, pageWidth / 2 + 25, yPos)

  // Second row
  yPos += 10
  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(8)
  doc.setFont("helvetica", "bold")
  doc.text("CONSULTOR:", margin + 5, yPos)
  doc.text("TIPO DE SOPORTE:", pageWidth / 2, yPos)

  doc.setTextColor(...COLORS.darkText)
  doc.setFontSize(10)
  doc.setFont("helvetica", "normal")
  doc.text(report.consultant.name, margin + 30, yPos)
  
  const supportTypesText = report.supportTypes.map(t => SUPPORT_TYPE_LABELS[t] || t).join(", ")
  doc.text(supportTypesText, pageWidth / 2 + 40, yPos)

  // ===== ACTIVITIES TABLE =====
  yPos = 112

  // Section title
  doc.setTextColor(...COLORS.primary)
  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.text("DETALLE DE ACTIVIDADES", margin, yPos)

  // Underline
  doc.setDrawColor(...COLORS.primary)
  doc.setLineWidth(0.5)
  doc.line(margin, yPos + 2, margin + 55, yPos + 2)

  yPos += 8

  const tableData = report.activities.map((activity, index) => [
    (index + 1).toString(),
    activity.day?.toString() || "-",
    activity.description,
    activity.contactName,
    activity.hours.toFixed(2),
    activity.status === "COMPLETADO" ? "Completado" : "En Proceso",
  ])

  autoTable(doc, {
    startY: yPos,
    head: [["#", "Día", "Descripción", "Contacto", "Horas", "Estado"]],
    body: tableData,
    theme: "grid",
    styles: {
      fontSize: 9,
      cellPadding: 3,
      textColor: COLORS.darkText,
      lineColor: COLORS.mediumGray,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: COLORS.primary,
      textColor: COLORS.white,
      fontStyle: "bold",
      fontSize: 9,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },  // #
      1: { cellWidth: 15, halign: "center" },  // Day
      2: { cellWidth: 65 },                     // Description
      3: { cellWidth: 35 },                     // Contact
      4: { cellWidth: 18, halign: "center" },  // Hours
      5: { cellWidth: 27, halign: "center" },  // Status
    },
    alternateRowStyles: {
      fillColor: COLORS.lightGray,
    },
    margin: { left: margin, right: margin },
  })

  // ===== SUMMARY SECTION =====
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  yPos = (doc as any).lastAutoTable.finalY + 10

  // Summary line
  doc.setDrawColor(...COLORS.mediumGray)
  doc.setLineWidth(0.3)
  doc.line(margin, yPos, pageWidth - margin, yPos)

  yPos += 8
  
  // Activities count
  const completedCount = report.activities.filter(a => a.status === "COMPLETADO").length
  const inProgressCount = report.activities.length - completedCount

  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(9)
  doc.setFont("helvetica", "normal")
  doc.text(`Total de actividades: ${report.activities.length}  |  Completadas: ${completedCount}  |  En proceso: ${inProgressCount}`, margin, yPos)

  // Total hours (right aligned)
  doc.setTextColor(...COLORS.primary)
  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.text(`TOTAL HORAS: ${report.totalHours.toFixed(2)}`, pageWidth - margin, yPos, { align: "right" })

  // ===== OBSERVATIONS SECTION =====
  if (report.observations) {
    yPos += 15
    
    // Section title
    doc.setTextColor(...COLORS.primary)
    doc.setFontSize(11)
    doc.setFont("helvetica", "bold")
    doc.text("OBSERVACIONES", margin, yPos)
    
    doc.setDrawColor(...COLORS.primary)
    doc.setLineWidth(0.5)
    doc.line(margin, yPos + 2, margin + 38, yPos + 2)

    yPos += 8

    // Observations text - Convert HTML to plain text
    doc.setTextColor(...COLORS.darkText)
    doc.setFontSize(9)
    doc.setFont("helvetica", "normal")
    const plainTextObservations = convert(report.observations, {
      wordwrap: false,
      preserveNewlines: true,
      selectors: [
        { selector: 'ul', options: { itemPrefix: '• ' } },
        { selector: 'ol', options: { itemPrefix: '' } },
        { selector: 'li', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
        { selector: 'p', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
        { selector: 'h2', options: { uppercase: false, leadingLineBreaks: 2, trailingLineBreaks: 1 } },
        { selector: 'blockquote', options: { trimEmptyLines: true } },
      ]
    })
    const obsLines = doc.splitTextToSize(plainTextObservations.trim(), pageWidth - (margin * 2))
    doc.text(obsLines, margin, yPos)
  }

  // ===== FOOTER =====
  // Footer line
  doc.setDrawColor(...COLORS.primary)
  doc.setLineWidth(0.5)
  doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15)

  // Footer content
  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")
  
  const generationDate = new Date().toLocaleDateString("es-MX", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
  doc.text(`Generado: ${generationDate}`, margin, pageHeight - 10)
  doc.text(`Ref: ${report.id.substring(0, 8).toUpperCase()}`, pageWidth / 2, pageHeight - 10, { align: "center" })
  doc.setTextColor(...COLORS.accent)
  doc.text(COMPANY_INFO.website, pageWidth - margin, pageHeight - 10, { align: "right" })

  // Get PDF as Buffer
  const arrayBuffer = doc.output("arraybuffer")
  const buffer = Buffer.from(arrayBuffer)

  return { buffer, fileName }
}

/**
 * Generates a grouped PDF with multiple reports from different consultants
 * for the same client and period. Each report is added as a new page.
 */
export async function generateGroupedReportPDF(reports: ReportData[]): Promise<GeneratedPDF> {
  if (reports.length === 0) {
    throw new Error("No reports provided for grouped PDF generation")
  }

  // Use first report for metadata (all should have same client, month, year)
  const firstReport = reports[0]
  const monthName = MONTH_NAMES[firstReport.month - 1]
  const clientPrefix = firstReport.client.name.substring(0, 3).toUpperCase()
  const fileName = `${clientPrefix} ${firstReport.month} ${firstReport.year}.pdf`

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 15

  // Generate each report as a separate page
  for (let i = 0; i < reports.length; i++) {
    const report = reports[i]

    // Add new page for subsequent reports
    if (i > 0) {
      doc.addPage()
    }

    // ===== HEADER SECTION (Clean white background) =====
    // Try to add logo
    try {
      const logoUrl = `${process.env.AUTH_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000'}/logo.png`
      const response = await fetch(logoUrl)
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer()
        const base64 = Buffer.from(arrayBuffer).toString('base64')
        const logoBase64 = `data:image/png;base64,${base64}`
        doc.addImage(logoBase64, "PNG", margin, 10, 35, 35)
      }
    } catch (error) {
      console.log("Could not add logo to PDF:", error)
    }

    // Company info (right side of header)
    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(8)
    doc.setFont("helvetica", "normal")
    doc.text(COMPANY_INFO.address, pageWidth - margin, 12, { align: "right" })
    doc.text(COMPANY_INFO.colony, pageWidth - margin, 17, { align: "right" })
    doc.text(`${COMPANY_INFO.postalCode}  ${COMPANY_INFO.phone}`, pageWidth - margin, 22, { align: "right" })
    doc.text(COMPANY_INFO.delegation, pageWidth - margin, 27, { align: "right" })
    doc.setTextColor(...COLORS.accent)
    doc.setFont("helvetica", "bold")
    doc.text(COMPANY_INFO.website, pageWidth - margin, 32, { align: "right" })

    // Horizontal line separator
    doc.setDrawColor(...COLORS.primary)
    doc.setLineWidth(0.8)
    doc.line(margin, 48, pageWidth - margin, 48)

    // Document title
    doc.setTextColor(...COLORS.primary)
    doc.setFontSize(16)
    doc.setFont("helvetica", "bold")
    doc.text("REGISTRO DE ACTIVIDADES", pageWidth / 2, 58, { align: "center" })

    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(12)
    doc.setFont("helvetica", "normal")
    doc.text(`${monthName} ${report.year}`, pageWidth / 2, 65, { align: "center" })

    // ===== INFO SECTION =====
    let yPos = 75

    // Draw info box
    doc.setDrawColor(...COLORS.mediumGray)
    doc.setLineWidth(0.3)
    doc.roundedRect(margin, yPos, pageWidth - (margin * 2), 28, 2, 2, "S")

    // Info content - First row
    yPos += 8
    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(8)
    doc.setFont("helvetica", "bold")
    doc.text("CLIENTE:", margin + 5, yPos)
    doc.text("PROYECTO:", pageWidth / 2, yPos)

    doc.setTextColor(...COLORS.darkText)
    doc.setFontSize(10)
    doc.setFont("helvetica", "normal")
    doc.text(report.client.name, margin + 25, yPos)
    doc.text(report.project.name, pageWidth / 2 + 25, yPos)

    // Second row
    yPos += 10
    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(8)
    doc.setFont("helvetica", "bold")
    doc.text("CONSULTOR:", margin + 5, yPos)
    doc.text("TIPO DE SOPORTE:", pageWidth / 2, yPos)

    doc.setTextColor(...COLORS.darkText)
    doc.setFontSize(10)
    doc.setFont("helvetica", "normal")
    doc.text(report.consultant.name, margin + 30, yPos)
    
    const supportTypesText = report.supportTypes.map(t => SUPPORT_TYPE_LABELS[t] || t).join(", ")
    doc.text(supportTypesText, pageWidth / 2 + 40, yPos)

    // ===== ACTIVITIES TABLE =====
    yPos = 112

    // Section title
    doc.setTextColor(...COLORS.primary)
    doc.setFontSize(11)
    doc.setFont("helvetica", "bold")
    doc.text("DETALLE DE ACTIVIDADES", margin, yPos)

    // Underline
    doc.setDrawColor(...COLORS.primary)
    doc.setLineWidth(0.5)
    doc.line(margin, yPos + 2, margin + 55, yPos + 2)

    yPos += 8

    const tableData = report.activities.map((activity, index) => [
      (index + 1).toString(),
      activity.day?.toString() || "-",
      activity.description,
      activity.contactName,
      activity.hours.toFixed(2),
      activity.status === "COMPLETADO" ? "Completado" : "En Proceso",
    ])

    autoTable(doc, {
      startY: yPos,
      head: [["#", "Día", "Descripción", "Contacto", "Horas", "Estado"]],
      body: tableData,
      theme: "grid",
      styles: {
        fontSize: 9,
        cellPadding: 3,
        textColor: COLORS.darkText,
        lineColor: COLORS.mediumGray,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: COLORS.primary,
        textColor: COLORS.white,
        fontStyle: "bold",
        fontSize: 9,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },  // #
        1: { cellWidth: 15, halign: "center" },  // Day
        2: { cellWidth: 65 },                     // Description
        3: { cellWidth: 35 },                     // Contact
        4: { cellWidth: 18, halign: "center" },  // Hours
        5: { cellWidth: 27, halign: "center" },  // Status
      },
      alternateRowStyles: {
        fillColor: COLORS.lightGray,
      },
      margin: { left: margin, right: margin },
    })

    // ===== SUMMARY SECTION =====
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    yPos = (doc as any).lastAutoTable.finalY + 10

    // Summary line
    doc.setDrawColor(...COLORS.mediumGray)
    doc.setLineWidth(0.3)
    doc.line(margin, yPos, pageWidth - margin, yPos)

    yPos += 8
    
    // Activities count
    const completedCount = report.activities.filter(a => a.status === "COMPLETADO").length
    const inProgressCount = report.activities.length - completedCount

    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(9)
    doc.setFont("helvetica", "normal")
    doc.text(`Total de actividades: ${report.activities.length}  |  Completadas: ${completedCount}  |  En proceso: ${inProgressCount}`, margin, yPos)

    // Total hours (right aligned)
    doc.setTextColor(...COLORS.primary)
    doc.setFontSize(11)
    doc.setFont("helvetica", "bold")
    doc.text(`TOTAL HORAS: ${report.totalHours.toFixed(2)}`, pageWidth - margin, yPos, { align: "right" })

    // ===== OBSERVATIONS SECTION =====
    if (report.observations) {
      yPos += 15
      
      // Section title
      doc.setTextColor(...COLORS.primary)
      doc.setFontSize(11)
      doc.setFont("helvetica", "bold")
      doc.text("OBSERVACIONES", margin, yPos)
      
      doc.setDrawColor(...COLORS.primary)
      doc.setLineWidth(0.5)
      doc.line(margin, yPos + 2, margin + 38, yPos + 2)

      yPos += 8

      // Observations text - Convert HTML to plain text
      doc.setTextColor(...COLORS.darkText)
      doc.setFontSize(9)
      doc.setFont("helvetica", "normal")
      const plainTextObservations = convert(report.observations, {
        wordwrap: false,
        preserveNewlines: true,
        selectors: [
          { selector: 'ul', options: { itemPrefix: '• ' } },
          { selector: 'ol', options: { itemPrefix: '' } },
          { selector: 'li', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
          { selector: 'p', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
          { selector: 'h2', options: { uppercase: false, leadingLineBreaks: 2, trailingLineBreaks: 1 } },
          { selector: 'blockquote', options: { trimEmptyLines: true } },
        ]
      })
      const obsLines = doc.splitTextToSize(plainTextObservations.trim(), pageWidth - (margin * 2))
      doc.text(obsLines, margin, yPos)
    }

    // ===== FOOTER =====
    // Footer line
    doc.setDrawColor(...COLORS.primary)
    doc.setLineWidth(0.5)
    doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15)

    // Footer content
    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(8)
    doc.setFont("helvetica", "normal")
    
    const generationDate = new Date().toLocaleDateString("es-MX", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })
    doc.text(`Generado: ${generationDate}`, margin, pageHeight - 10)
    doc.text(`Ref: ${report.id.substring(0, 8).toUpperCase()}`, pageWidth / 2, pageHeight - 10, { align: "center" })
    doc.setTextColor(...COLORS.accent)
    doc.text(COMPANY_INFO.website, pageWidth - margin, pageHeight - 10, { align: "right" })
  }

  // Get PDF as Buffer
  const arrayBuffer = doc.output("arraybuffer")
  const buffer = Buffer.from(arrayBuffer)

  return { buffer, fileName }
}
