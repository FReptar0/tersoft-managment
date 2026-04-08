import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"

// GET /api/projects/[id]/tasks/[taskId]/comments - Get all comments for a task
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: projectId, taskId } = await params

    // Verify task exists and belongs to project
    const task = await prisma.task.findUnique({
      where: { id: taskId, projectId, deletedAt: null },
      include: { project: true },
    })

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 })
    }

    // For CLIENT role, ensure they can only see tasks from their own projects
    if (session.user.isClientRole && session.user.clientId) {
      if (task.project.clientId !== session.user.clientId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
    }

    // Fetch comments
    const comments = await prisma.taskComment.findMany({
      where: {
        taskId,
        deletedAt: null,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    })

    return NextResponse.json({
      comments,
      total: comments.length,
    })
  } catch (error) {
    console.error("Error fetching comments:", error)
    return NextResponse.json(
      { error: "Failed to fetch comments" },
      { status: 500 }
    )
  }
}

// POST /api/projects/[id]/tasks/[taskId]/comments - Create a new comment
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "manage_comments")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: projectId, taskId } = await params
    const body = await request.json()
    const { content } = body

    if (!content || typeof content !== "string" || content.trim().length === 0) {
      return NextResponse.json(
        { error: "Comment content is required" },
        { status: 400 }
      )
    }

    // Verify task exists and belongs to project
    const task = await prisma.task.findUnique({
      where: { id: taskId, projectId, deletedAt: null },
      include: { project: true },
    })

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 })
    }

    // For CLIENT role, ensure they can only comment on tasks from their own projects
    if (session.user.isClientRole && session.user.clientId) {
      if (task.project.clientId !== session.user.clientId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
    }

    // Create comment
    const comment = await prisma.taskComment.create({
      data: {
        content: content.trim(),
        taskId,
        userId: session.user.id,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    })

    return NextResponse.json(comment, { status: 201 })
  } catch (error) {
    console.error("Error creating comment:", error)
    return NextResponse.json(
      { error: "Failed to create comment" },
      { status: 500 }
    )
  }
}
