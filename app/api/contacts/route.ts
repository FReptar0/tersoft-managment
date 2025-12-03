import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { clientId, name, email, phone, isPrimary } = body

    if (!clientId || !name) {
      return NextResponse.json(
        { error: "Client ID and name are required" },
        { status: 400 }
      )
    }

    const contact = await prisma.clientContact.create({
      data: {
        clientId,
        name,
        email: email || null,
        phone: phone || null,
        isPrimary: isPrimary || false,
      },
    })

    return NextResponse.json(contact, { status: 201 })
  } catch (error) {
    console.error("Error creating contact:", error)
    return NextResponse.json(
      { error: "Failed to create contact" },
      { status: 500 }
    )
  }
}
