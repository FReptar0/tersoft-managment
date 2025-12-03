import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import archiver from "archiver"
import { generateReportPDF } from "@/lib/pdf-generator"
import { PassThrough } from "stream"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only ADMIN and SUPERVISOR can download bulk reports
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can download bulk reports" },
        { status: 403 }
      )
    }

    const { id: projectId } = await params
    const { searchParams } = new URL(request.url)
    const month = searchParams.get("month")
    const year = searchParams.get("year")

    if (!month || !year) {
      return NextResponse.json(
        { error: "Month and year parameters are required" },
        { status: 400 }
      )
    }

    // Fetch the project to get client info
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        client: true,
      },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    // Fetch all published reports for this project and period with full data for PDF generation
    const reports = await prisma.monthlyReport.findMany({
      where: {
        projectId,
        month: parseInt(month),
        year: parseInt(year),
        status: "PUBLISHED",
        deletedAt: null,
      },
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

    if (reports.length === 0) {
      return NextResponse.json(
        { error: "No published reports found for this period" },
        { status: 404 }
      )
    }

    const zipFileName = `${project.client.name}_${project.name}_${month}-${year}.zip`.replace(/\s+/g, "_")

    // Create zip archive in memory
    const archive = archiver("zip", { zlib: { level: 9 } })
    const chunks: Buffer[] = []

    // Collect chunks from the archive stream
    archive.on("data", (chunk: Buffer) => chunks.push(chunk))

    // Generate and add each PDF to the zip (all in memory)
    for (const report of reports) {
      const { buffer, fileName } = await generateReportPDF(report as any)
      // Add consultant name to filename to differentiate reports
      const consultantName = report.consultant.name.replace(/\s+/g, "_")
      const uniqueFileName = `${consultantName}_${fileName}`
      archive.append(buffer, { name: uniqueFileName })
    }

    await archive.finalize()

    // Wait for archive to finish and combine all chunks
    await new Promise<void>((resolve, reject) => {
      archive.on("end", resolve)
      archive.on("error", reject)
    })

    const zipBuffer = Buffer.concat(chunks)

    return new NextResponse(zipBuffer, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipFileName}"`,
      },
    })
  } catch (error) {
    console.error("Error downloading bulk reports:", error)
    return NextResponse.json(
      { error: "Failed to download reports" },
      { status: 500 }
    )
  }
}
