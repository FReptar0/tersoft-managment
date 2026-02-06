import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import { generateGroupedReportPDF } from "@/lib/pdf-generator"
import JSZip from "jszip"

export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission("reports", "download")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const body = await request.json()
    const { reportIds } = body

    if (!reportIds || !Array.isArray(reportIds) || reportIds.length === 0) {
      return NextResponse.json(
        { error: "Report IDs are required" },
        { status: 400 }
      )
    }

    // Get reports with all necessary data
    const reports = await prisma.monthlyReport.findMany({
      where: {
        id: { in: reportIds },
        status: "PUBLISHED", // Only allow published reports
        deletedAt: null,
      },
      include: {
        consultant: {
          select: {
            name: true,
            email: true,
          },
        },
        client: {
          select: {
            name: true,
            type: true,
            contacts: {
              where: { deletedAt: null },
              select: {
                name: true,
                email: true,
                phone: true,
                isPrimary: true,
              },
            },
          },
        },
        project: {
          select: {
            name: true,
          },
        },
        activities: {
          where: { deletedAt: null },
          orderBy: { day: "asc" },
        },
      },
    })

    if (reports.length === 0) {
      return NextResponse.json(
        { error: "No published reports found" },
        { status: 404 }
      )
    }

    // Group reports by client, month, and year
    const groupedReports = new Map<string, typeof reports>()

    for (const report of reports) {
      const key = `${report.clientId}-${report.year}-${report.month}`
      if (!groupedReports.has(key)) {
        groupedReports.set(key, [])
      }
      groupedReports.get(key)!.push(report)
    }

    // If only ONE client/month group, return single PDF directly (not ZIP)
    if (groupedReports.size === 1) {
      const [groupReports] = Array.from(groupedReports.values())
      const { buffer, fileName } = await generateGroupedReportPDF(groupReports)

      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Content-Length": buffer.length.toString(),
        },
      })
    }

    // Multiple client/month groups: Create a ZIP archive
    const zip = new JSZip()

    // Generate PDFs for each group
    for (const [, groupReports] of groupedReports) {
      try {
        const { buffer, fileName } = await generateGroupedReportPDF(groupReports)
        zip.file(fileName, buffer)
      } catch (error) {
        console.error(`Error generating grouped PDF:`, error)
        // Continue with other groups even if one fails
      }
    }

    // Generate the ZIP file as a buffer
    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 9 }
    })

    // Generate filename for the ZIP: Reportes_YYYY-MM-DD_HHMMSS.zip
    const now = new Date()
    const timestamp = now
      .toISOString()
      .replace(/[:.]/g, "-")
      .split("T")
      .join("_")
      .slice(0, -5)
    const zipFilename = `Reportes_${timestamp}.zip`

    // Return the ZIP file
    // Convert Buffer to Uint8Array for NextResponse compatibility
    return new NextResponse(new Uint8Array(zipBuffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipFilename}"`,
        "Content-Length": zipBuffer.length.toString(),
      },
    })
  } catch (error) {
    console.error("Error generating bulk download:", error)
    return NextResponse.json(
      { error: "Failed to generate bulk download" },
      { status: 500 }
    )
  }
}
