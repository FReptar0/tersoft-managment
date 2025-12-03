import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { createReportSchema } from "@/lib/validations"

export async function GET() {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const reports = await prisma.monthlyReport.findMany({
      where: {
        deletedAt: null,
        // Filter based on role - consultants can only see their own reports
        ...(session.user.role === "CONSULTANT" && {
          consultantId: session.user.id,
        }),
      },
      include: {
        client: true,
        project: true,
        consultant: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        activities: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            day: "asc",
          },
        },
        _count: {
          select: {
            activities: {
              where: {
                deletedAt: null,
              },
            },
          },
        },
      },
      orderBy: [
        { year: "desc" },
        { month: "desc" },
        { createdAt: "desc" },
      ],
    })

    return NextResponse.json(reports)
  } catch (error) {
    console.error("Error fetching reports:", error)
    return NextResponse.json(
      { error: "Failed to fetch reports" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()

    // Validate input with Zod
    const validation = createReportSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.errors },
        { status: 400 }
      )
    }

    const { clientId, projectId, month, year, supportTypes } = validation.data

    // Validate that company clients have at least one contact
    const client = await prisma.client.findUnique({
      where: { id: clientId },
      include: { contacts: true }
    })

    if (!client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      )
    }

    if (client.type === "COMPANY" && client.contacts.length === 0) {
      return NextResponse.json(
        { error: "Cannot create report for a company without contacts. Please add at least one contact first." },
        { status: 400 }
      )
    }

    // Check if report already exists for this client/month/year (only among non-deleted reports)
    const existing = await prisma.monthlyReport.findFirst({
      where: {
        clientId,
        month,
        year,
        deletedAt: null,
      },
    })

    if (existing) {
      return NextResponse.json(
        { error: "A report already exists for this client and month" },
        { status: 409 }
      )
    }

    // Create period string (e.g., "oct-25")
    const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    const period = `${monthNames[month - 1]}-${year.toString().slice(-2)}`

    const report = await prisma.monthlyReport.create({
      data: {
        clientId,
        projectId,
        consultantId: session.user.id,
        month,
        year,
        period,
        supportTypes: supportTypes || [],
        status: "DRAFT",
        autoCreated: false,
      },
      include: {
        client: true,
        project: true,
        consultant: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    return NextResponse.json(report, { status: 201 })
  } catch (error) {
    console.error("Error creating report:", error)
    return NextResponse.json(
      { error: "Failed to create report" },
      { status: 500 }
    )
  }
}
