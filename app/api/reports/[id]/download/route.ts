import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import { generateReportPDF } from "@/lib/pdf-generator"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "download")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id: reportId } = await params

    // Fetch the full report data needed to generate PDF
    const report = await prisma.monthlyReport.findUnique({
      where: { id: reportId, deletedAt: null },
      include: {
        client: true,
        project: true,
        consultant: {
          select: {
            name: true,
          },
        },
        activities: {
          orderBy: {
            day: "asc",
          },
        },
      },
    })

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // Only allow downloading published reports
    if (report.status !== "PUBLISHED") {
      return NextResponse.json(
        { error: "Only published reports can be downloaded" },
        { status: 400 }
      )
    }

    // Generate PDF in memory (no file system access needed)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { buffer, fileName } = await generateReportPDF(report as any)

    // Check if this is a preview request (inline) or download request (attachment)
    const { searchParams } = new URL(request.url)
    const isPreview = searchParams.get("preview") === "true"
    const disposition = isPreview ? "inline" : "attachment"

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${fileName}"`,
      },
    })
  } catch (error) {
    console.error("Error downloading PDF:", error)
    return NextResponse.json(
      { error: "Failed to download PDF" },
      { status: 500 }
    )
  }
}
