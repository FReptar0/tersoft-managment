import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import * as XLSX from "xlsx-js-style"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { parseDate } from "@/lib/time-utils"

type TaskForExport = {
  id: string
  name: string
  description: string | null
  wbsCode: string | null
  status: string
  priority: string
  progress: number
  startDate: string | null
  endDate: string | null
  assignee: {
    name: string
  } | null
  dependencies?: Array<{
    id: string
    predecessorId: string
    dependencyType: string
    lagDays: number
    predecessor: {
      id: string
      name: string
      wbsCode: string | null
    }
  }>
}

// Spanish translations for status and priority
const statusTranslations: Record<string, string> = {
  TODO: "Por Hacer",
  IN_PROGRESS: "En Progreso",
  BLOCKED: "Bloqueada",
  REVIEW: "En Revisión",
  DONE: "Completada",
  CANCELLED: "Cancelada",
}

const priorityTranslations: Record<string, string> = {
  LOW: "Baja",
  MEDIUM: "Media",
  HIGH: "Alta",
  URGENT: "Urgente",
}

const dependencyTypeAbbreviations: Record<string, string> = {
  FINISH_TO_START: "FS",
  START_TO_START: "SS",
  FINISH_TO_FINISH: "FF",
  START_TO_FINISH: "SF",
}

/**
 * Sorts WBS codes in hierarchical order (1, 1.1, 1.1.1, 1.2, 2, 2.1, etc.)
 */
function compareWbsCodes(a: string | null, b: string | null): number {
  if (!a && !b) return 0
  if (!a) return 1
  if (!b) return -1

  const aParts = a.split(".").map(Number)
  const bParts = b.split(".").map(Number)

  const maxLength = Math.max(aParts.length, bParts.length)

  for (let i = 0; i < maxLength; i++) {
    const aVal = aParts[i] || 0
    const bVal = bParts[i] || 0

    if (aVal !== bVal) {
      return aVal - bVal
    }
  }

  return 0
}

/**
 * Format dependencies for export (e.g., "1.1 (FS), 1.2 (SS+2d)")
 */
function formatDependencies(task: TaskForExport): string {
  if (!task.dependencies || task.dependencies.length === 0) {
    return "-"
  }

  return task.dependencies
    .map((dep) => {
      const wbs = dep.predecessor.wbsCode || dep.predecessor.name
      const type = dependencyTypeAbbreviations[dep.dependencyType] || dep.dependencyType
      const lag = dep.lagDays > 0 ? `+${dep.lagDays}d` : ""
      return `${wbs} (${type}${lag})`
    })
    .join(", ")
}

// Professional color palette - matching reports design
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
  website: "www.tersoft.mx", // TODO: Update to www.nexwork.app when rebranding
}

/**
 * Export tasks to CSV format
 */
export function exportToCSV(tasks: TaskForExport[], projectName: string) {
  // Sort tasks by WBS code before exporting
  const sortedTasks = [...tasks].sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode))

  const headers = [
    "ID",
    "Nombre de la Tarea",
    "Descripción",
    "Estado",
    "Prioridad",
    "Progreso (%)",
    "Fecha de Inicio",
    "Fecha de Cierre",
    "Asignado a",
    "Predecesoras",
  ]

  const rows = sortedTasks.map((task) => [
    task.wbsCode || "",
    task.name,
    task.description || "",
    statusTranslations[task.status] || task.status,
    priorityTranslations[task.priority] || task.priority,
    task.progress.toString(),
    task.startDate && parseDate(task.startDate) ? format(parseDate(task.startDate)!, "dd/MM/yyyy") : "",
    task.endDate && parseDate(task.endDate) ? format(parseDate(task.endDate)!, "dd/MM/yyyy") : "",
    task.assignee?.name || "Sin asignar",
    formatDependencies(task),
  ])

  const csvContent = [
    headers.join(","),
    ...rows.map((row) =>
      row.map((cell) => {
        // Escape quotes and wrap in quotes if contains comma
        const escaped = cell.replace(/"/g, '""')
        return escaped.includes(",") ? `"${escaped}"` : escaped
      }).join(",")
    ),
  ].join("\n")

  // Add BOM for Excel compatibility with UTF-8
  const BOM = "\uFEFF"
  const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" })
  const link = document.createElement("a")
  const url = URL.createObjectURL(blob)

  link.setAttribute("href", url)
  link.setAttribute("download", `${projectName}_plan_de_trabajo_${format(new Date(), "yyyy-MM-dd")}.csv`)
  link.style.visibility = "hidden"
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * Export tasks to XLSX format with professional styling
 */
export function exportToXLSX(tasks: TaskForExport[], projectName: string, clientName: string) {
  // Sort tasks by WBS code before exporting
  const sortedTasks = [...tasks].sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode))

  // Create workbook
  const workbook = XLSX.utils.book_new()

  // Title and info rows
  const titleRows = [
    ["PLAN DE TRABAJO"],
    [`Proyecto: ${projectName}`],
    [`Cliente: ${clientName}`],
    [`Fecha: ${format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: es })}`],
    [], // Empty row
    // Summary statistics
    ["RESUMEN DEL PROYECTO"],
    [
      "Total de Tareas",
      "Por Hacer",
      "En Progreso",
      "Completadas",
      "Progreso Promedio"
    ],
    [
      sortedTasks.length,
      sortedTasks.filter(t => t.status === "TODO").length,
      sortedTasks.filter(t => t.status === "IN_PROGRESS").length,
      sortedTasks.filter(t => t.status === "DONE").length,
      `${sortedTasks.length > 0 ? Math.round(sortedTasks.reduce((sum, t) => sum + t.progress, 0) / sortedTasks.length) : 0}%`
    ],
    [], // Empty row
    ["DETALLE DE TAREAS"], // Section header
  ]

  // Table headers
  const headers = [
    "ID",
    "Nombre de la Tarea",
    "Descripción",
    "Estado",
    "Prioridad",
    "Progreso (%)",
    "Fecha de Inicio",
    "Fecha de Cierre",
    "Asignado a",
    "Predecesoras",
  ]

  // Data rows
  const rows = sortedTasks.map((task) => [
    task.wbsCode || "",
    task.name,
    task.description || "",
    statusTranslations[task.status] || task.status,
    priorityTranslations[task.priority] || task.priority,
    task.progress,
    task.startDate && parseDate(task.startDate) ? format(parseDate(task.startDate)!, "dd/MM/yyyy") : "",
    task.endDate && parseDate(task.endDate) ? format(parseDate(task.endDate)!, "dd/MM/yyyy") : "",
    task.assignee?.name || "Sin asignar",
    formatDependencies(task),
  ])

  // Combine all data
  const allData = [...titleRows, headers, ...rows]
  const worksheet = XLSX.utils.aoa_to_sheet(allData)

  // Set column widths
  worksheet["!cols"] = [
    { wch: 12 }, // ID
    { wch: 35 }, // Task Name
    { wch: 45 }, // Description
    { wch: 15 }, // Status
    { wch: 12 }, // Priority
    { wch: 12 }, // Progress
    { wch: 15 }, // Start Date
    { wch: 15 }, // End Date
    { wch: 25 }, // Assignee
    { wch: 30 }, // Predecessors
  ]

  // Apply styles (note: basic XLSX doesn't support full styling, but we can use cell formatting)
  const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1")

  // Style title (row 1)
  if (worksheet["A1"]) {
    worksheet["A1"].s = {
      font: { bold: true, sz: 16, color: { rgb: "003366" } },
      alignment: { horizontal: "left" }
    }
  }

  // Style project info rows (2-4)
  for (let row = 1; row <= 3; row++) {
    const cellRef = XLSX.utils.encode_cell({ r: row, c: 0 })
    if (worksheet[cellRef]) {
      worksheet[cellRef].s = {
        font: { sz: 11 },
        alignment: { horizontal: "left" }
      }
    }
  }

  // Style "RESUMEN DEL PROYECTO" header (row 6)
  if (worksheet["A6"]) {
    worksheet["A6"].s = {
      font: { bold: true, sz: 12, color: { rgb: "003366" } },
      alignment: { horizontal: "left" }
    }
  }

  // Style summary headers (row 7)
  for (let col = 0; col < 5; col++) {
    const cellRef = XLSX.utils.encode_cell({ r: 6, c: col })
    if (worksheet[cellRef]) {
      worksheet[cellRef].s = {
        font: { bold: true, sz: 10 },
        fill: { fgColor: { rgb: "E8E8E8" } },
        alignment: { horizontal: "center" }
      }
    }
  }

  // Style summary values (row 8)
  for (let col = 0; col < 5; col++) {
    const cellRef = XLSX.utils.encode_cell({ r: 7, c: col })
    if (worksheet[cellRef]) {
      worksheet[cellRef].s = {
        font: { bold: true, sz: 11, color: { rgb: "003366" } },
        alignment: { horizontal: "center" }
      }
    }
  }

  // Style "DETALLE DE TAREAS" header (row 10)
  if (worksheet["A10"]) {
    worksheet["A10"].s = {
      font: { bold: true, sz: 12, color: { rgb: "003366" } },
      alignment: { horizontal: "left" }
    }
  }

  // Style table headers (row 11)
  const headerRow = 10
  for (let col = 0; col <= 9; col++) {
    const cellRef = XLSX.utils.encode_cell({ r: headerRow, c: col })
    if (worksheet[cellRef]) {
      worksheet[cellRef].s = {
        font: { bold: true, color: { rgb: "FFFFFF" }, sz: 10 },
        fill: { fgColor: { rgb: "003366" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: {
          top: { style: "thin", color: { rgb: "000000" } },
          bottom: { style: "thin", color: { rgb: "000000" } },
          left: { style: "thin", color: { rgb: "000000" } },
          right: { style: "thin", color: { rgb: "000000" } }
        }
      }
    }
  }

  // Style data rows with alternating colors
  for (let row = headerRow + 1; row <= range.e.r; row++) {
    const isEvenRow = (row - headerRow) % 2 === 0
    for (let col = 0; col <= 9; col++) {
      const cellRef = XLSX.utils.encode_cell({ r: row, c: col })
      if (worksheet[cellRef]) {
        worksheet[cellRef].s = {
          font: { sz: 10 },
          fill: isEvenRow ? { fgColor: { rgb: "F8F8F8" } } : undefined,
          alignment: {
            horizontal: col === 0 || col >= 3 && col <= 5 ? "center" : "left",
            vertical: "top",
            wrapText: col === 1 || col === 2 // Wrap text for Task Name and Description
          },
          border: {
            top: { style: "thin", color: { rgb: "C8C8C8" } },
            bottom: { style: "thin", color: { rgb: "C8C8C8" } },
            left: { style: "thin", color: { rgb: "C8C8C8" } },
            right: { style: "thin", color: { rgb: "C8C8C8" } }
          }
        }
      }
    }
  }

  // Merge cells for title
  worksheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }, // Title
    { s: { r: 5, c: 0 }, e: { r: 5, c: 9 } }, // "RESUMEN DEL PROYECTO"
    { s: { r: 9, c: 0 }, e: { r: 9, c: 9 } }, // "DETALLE DE TAREAS"
  ]

  // Add worksheet to workbook
  XLSX.utils.book_append_sheet(workbook, worksheet, "Plan de Trabajo")

  // Write file (xlsx-js-style automatically handles styling)
  XLSX.writeFile(workbook, `${projectName}_plan_de_trabajo_${format(new Date(), "yyyy-MM-dd")}.xlsx`)
}

/**
 * Export tasks to PDF format with professional design matching reports
 */
export async function exportToPDF(tasks: TaskForExport[], projectName: string, clientName: string) {
  // Sort tasks by WBS code before exporting
  const sortedTasks = [...tasks].sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode))

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 15

  // ===== HEADER SECTION =====
  // Add logo
  try {
    const logoUrl = `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/logo.png`
    const response = await fetch(logoUrl)
    if (response.ok) {
      const blob = await response.blob()
      const reader = new FileReader()
      await new Promise((resolve) => {
        reader.onloadend = () => {
          if (reader.result) {
            doc.addImage(reader.result as string, "PNG", margin, 10, 35, 35)
          }
          resolve(null)
        }
        reader.readAsDataURL(blob)
      })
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
  doc.text("PLAN DE TRABAJO", pageWidth / 2, 58, { align: "center" })

  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(11)
  doc.setFont("helvetica", "normal")
  doc.text(projectName, pageWidth / 2, 65, { align: "center" })

  // ===== INFO SECTION =====
  let yPos = 75

  // Draw info box
  doc.setDrawColor(...COLORS.mediumGray)
  doc.setLineWidth(0.3)
  doc.roundedRect(margin, yPos, pageWidth - (margin * 2), 18, 2, 2, "S")

  // Info content
  yPos += 8
  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(8)
  doc.setFont("helvetica", "bold")
  doc.text("CLIENTE:", margin + 5, yPos)
  doc.text("FECHA:", pageWidth / 2, yPos)

  doc.setTextColor(...COLORS.darkText)
  doc.setFontSize(10)
  doc.setFont("helvetica", "normal")
  doc.text(clientName, margin + 22, yPos)
  doc.text(format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: es }), pageWidth / 2 + 18, yPos)

  // ===== SUMMARY SECTION =====
  yPos = 100

  const todoCount = sortedTasks.filter(t => t.status === "TODO").length
  const inProgressCount = sortedTasks.filter(t => t.status === "IN_PROGRESS").length
  const doneCount = sortedTasks.filter(t => t.status === "DONE").length
  const avgProgress = sortedTasks.length > 0
    ? Math.round(sortedTasks.reduce((sum, t) => sum + t.progress, 0) / sortedTasks.length)
    : 0

  // Summary cards
  const summaryData = [
    ["Total de Tareas", sortedTasks.length.toString(), COLORS.primary],
    ["Por Hacer", todoCount.toString(), COLORS.secondary],
    ["En Progreso", inProgressCount.toString(), COLORS.accent],
    ["Completadas", doneCount.toString(), [34, 139, 34] as [number, number, number]],
    ["Progreso Promedio", `${avgProgress}%`, COLORS.primary],
  ]

  const cardWidth = 35
  const cardHeight = 18
  const cardSpacing = 3
  const totalCardsWidth = (cardWidth * 5) + (cardSpacing * 4)
  const startX = (pageWidth - totalCardsWidth) / 2

  summaryData.forEach((data, index) => {
    const x = startX + (index * (cardWidth + cardSpacing))

    // Card background
    doc.setFillColor(...COLORS.lightGray)
    doc.setDrawColor(...COLORS.mediumGray)
    doc.setLineWidth(0.2)
    doc.roundedRect(x, yPos, cardWidth, cardHeight, 2, 2, "FD")

    // Label
    doc.setTextColor(...COLORS.secondary)
    doc.setFontSize(7)
    doc.setFont("helvetica", "normal")
    doc.text(data[0] as string, x + cardWidth / 2, yPos + 6, { align: "center" })

    // Value
    doc.setTextColor(...(data[2] as [number, number, number]))
    doc.setFontSize(14)
    doc.setFont("helvetica", "bold")
    doc.text(data[1] as string, x + cardWidth / 2, yPos + 14, { align: "center" })
  })

  // ===== TASKS TABLE =====
  yPos = 125

  // Section title
  doc.setTextColor(...COLORS.primary)
  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.text("DETALLE DE TAREAS", margin, yPos)

  // Underline
  doc.setDrawColor(...COLORS.primary)
  doc.setLineWidth(0.5)
  doc.line(margin, yPos + 2, margin + 40, yPos + 2)

  yPos += 8

  // Prepare table data with better formatting
  const tableData = sortedTasks.map((task) => [
    task.wbsCode || "-",
    task.name.length > 35 ? task.name.substring(0, 32) + "..." : task.name,
    statusTranslations[task.status] || task.status,
    priorityTranslations[task.priority] || task.priority,
    `${task.progress}%`,
    task.startDate && parseDate(task.startDate) ? format(parseDate(task.startDate)!, "dd/MM/yy") : "-",
    task.endDate && parseDate(task.endDate) ? format(parseDate(task.endDate)!, "dd/MM/yy") : "-",
    (task.assignee?.name || "Sin asignar").length > 18
      ? (task.assignee?.name || "Sin asignar").substring(0, 15) + "..."
      : (task.assignee?.name || "Sin asignar"),
    formatDependencies(task).length > 25
      ? formatDependencies(task).substring(0, 22) + "..."
      : formatDependencies(task),
  ])

  autoTable(doc, {
    startY: yPos,
    head: [["ID", "Tarea", "Estado", "Prior.", "%", "Inicio", "Fin", "Asignado", "Predec."]],
    body: tableData,
    theme: "grid",
    styles: {
      fontSize: 7,
      cellPadding: 2,
      textColor: COLORS.darkText,
      lineColor: COLORS.mediumGray,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: COLORS.primary,
      textColor: COLORS.white,
      fontStyle: "bold",
      fontSize: 7,
    },
    columnStyles: {
      0: { cellWidth: 12, halign: "center" },  // ID
      1: { cellWidth: 42 },                     // Task name
      2: { cellWidth: 18, halign: "center" },  // Status
      3: { cellWidth: 14, halign: "center" },  // Priority
      4: { cellWidth: 10, halign: "center" },  // Progress
      5: { cellWidth: 14, halign: "center" },  // Start
      6: { cellWidth: 14, halign: "center" },  // End
      7: { cellWidth: 22 },                     // Assignee
      8: { cellWidth: 28 },                     // Predecessors
    },
    alternateRowStyles: {
      fillColor: COLORS.lightGray,
    },
    margin: { left: margin, right: margin },
  })

  // ===== FOOTER =====
  const footerY = pageHeight - 15

  // Footer line
  doc.setDrawColor(...COLORS.primary)
  doc.setLineWidth(0.5)
  doc.line(margin, footerY, pageWidth - margin, footerY)

  // Footer content
  doc.setTextColor(...COLORS.secondary)
  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")

  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: es })
  doc.text(`Generado: ${generationDate}`, margin, footerY + 5)

  // Page number
  const pageCount = (doc as any).internal.getNumberOfPages()
  doc.text(`Página 1 de ${pageCount}`, pageWidth / 2, footerY + 5, { align: "center" })

  doc.setTextColor(...COLORS.accent)
  doc.text(COMPANY_INFO.website, pageWidth - margin, footerY + 5, { align: "right" })

  doc.save(`${projectName}_plan_de_trabajo_${format(new Date(), "yyyy-MM-dd")}.pdf`)
}
