import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { TaskStatus, TaskPriority } from "@prisma/client"
import { updateParentProgressRecursive, constrainChildrenDatesRecursive } from "@/lib/task-utils"
import { generateNextWbsCode } from "@/lib/wbs-utils"
import { handleTaskCompletion, canRevertTaskDone } from "@/lib/task-completion"
import { areProjectDatesLocked } from "@/lib/project-validation"

// GET /api/projects/[id]/tasks - List all tasks for a project
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: projectId } = await params
    const { searchParams } = new URL(request.url)

    // Optional filters
    const status = searchParams.get("status") as TaskStatus | null
    const assigneeId = searchParams.get("assigneeId")
    const parentTaskId = searchParams.get("parentTaskId")

    // Verify project exists and user has access
    const whereProject: any = { id: projectId, deletedAt: null }

    // For CLIENT role, ensure they can only see their own projects
    if (session.user.role === "CLIENT" && session.user.clientId) {
      whereProject.clientId = session.user.clientId
    }

    const project = await prisma.project.findUnique({
      where: whereProject,
      include: { client: true },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    // Build query filters
    const where: any = {
      projectId,
      deletedAt: null,
    }

    if (status) {
      where.status = status
    }

    if (assigneeId) {
      where.assigneeId = assigneeId
    }

    // Only filter by parentTaskId if explicitly provided in query params
    if (parentTaskId !== undefined && parentTaskId !== null) {
      where.parentTaskId = parentTaskId === "null" ? null : parentTaskId
    }

    // Fetch tasks with relations
    const tasks = await prisma.task.findMany({
      where,
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        client: {
          select: {
            id: true,
            name: true,
            type: true,
          },
        },
        contact: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            client: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
          },
        },
        dependencies: {
          include: {
            predecessor: {
              select: {
                id: true,
                name: true,
                wbsCode: true,
              },
            },
          },
        },
        dependents: {
          include: {
            dependent: {
              select: {
                id: true,
                name: true,
                wbsCode: true,
              },
            },
          },
        },
        _count: {
          select: {
            subtasks: true,
            comments: true,
          },
        },
      },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    })

    return NextResponse.json({
      tasks,
      total: tasks.length,
    })
  } catch (error) {
    console.error("Error fetching tasks:", error)
    return NextResponse.json(
      { error: "Failed to fetch tasks" },
      { status: 500 }
    )
  }
}

// POST /api/projects/[id]/tasks - Create a new task
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // CLIENT users cannot create tasks
    if (session.user.role === "CLIENT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    // Only ADMIN and SUPERVISOR can create tasks
    if (
      session.user.role !== "ADMIN" &&
      session.user.role !== "SUPERVISOR" &&
      session.user.role !== "SUPERADMIN"
    ) {
      return NextResponse.json(
        { error: "Only administrators and supervisors can create tasks" },
        { status: 403 }
      )
    }

    const { id: projectId } = await params
    const body = await request.json()

    const {
      name,
      description,
      parentTaskId,
      status,
      priority,
      startDate,
      endDate,
      assigneeId,
      clientId,
      contactId,
      requestedById,
      progress,
      order,
    } = body

    // Validate required fields
    if (!name) {
      return NextResponse.json(
        { error: "Task name is required" },
        { status: 400 }
      )
    }

    // Verify project exists
    const project = await prisma.project.findUnique({
      where: { id: projectId, deletedAt: null },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    // Verify parent task exists if specified
    if (parentTaskId) {
      const parentTask = await prisma.task.findUnique({
        where: { id: parentTaskId, deletedAt: null },
      })

      if (!parentTask) {
        return NextResponse.json(
          { error: "Parent task not found" },
          { status: 404 }
        )
      }

      // Verify parent task is in same project
      if (parentTask.projectId !== projectId) {
        return NextResponse.json(
          { error: "Parent task must be in the same project" },
          { status: 400 }
        )
      }
    }

    // Verify assignee exists if specified
    if (assigneeId) {
      const assignee = await prisma.user.findUnique({
        where: { id: assigneeId, deletedAt: null },
      })

      if (!assignee) {
        return NextResponse.json(
          { error: "Assignee not found" },
          { status: 404 }
        )
      }
    }

    // Fetch all existing tasks to generate WBS code
    const existingTasks = await prisma.task.findMany({
      where: { projectId, deletedAt: null },
      select: { id: true, wbsCode: true, parentTaskId: true },
    })

    // Auto-generate WBS code
    const generatedWbsCode = generateNextWbsCode(existingTasks, parentTaskId || null)

    // Create the task
    const task = await prisma.task.create({
      data: {
        projectId,
        name,
        description,
        wbsCode: generatedWbsCode,
        parentTaskId,
        status: status || "TODO",
        priority: priority || "MEDIUM",
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        assigneeId,
        clientId,
        contactId,
        requestedById,
        progress: progress || 0,
        order: order || 0,
        createdBy: session.user.id,
      },
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        client: {
          select: {
            id: true,
            name: true,
            type: true,
          },
        },
        contact: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
          },
        },
      },
    })

    // Update parent progress if this task has a parent
    if (task.parentTaskId) {
      await updateParentProgressRecursive(task.id)
    }

    return NextResponse.json({ task }, { status: 201 })
  } catch (error) {
    console.error("Error creating task:", error)
    return NextResponse.json(
      { error: "Failed to create task" },
      { status: 500 }
    )
  }
}

// PUT /api/projects/[id]/tasks - Update a task
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: projectId } = await params
    const body = await request.json()
    const { taskId, ...updates } = body

    console.log("PUT /tasks - taskId:", taskId, "updates:", updates)

    if (!taskId) {
      return NextResponse.json(
        { error: "Task ID is required" },
        { status: 400 }
      )
    }

    // Verify task exists and belongs to project
    const existingTask = await prisma.task.findFirst({
      where: {
        id: taskId,
        projectId,
        deletedAt: null,
      },
      include: {
        _count: {
          select: {
            subtasks: true,
          },
        },
      },
    })

    if (!existingTask) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 })
    }

    // Only ADMIN, SUPERVISOR, or assigned user can update task
    if (
      session.user.role !== "ADMIN" &&
      session.user.role !== "SUPERVISOR" &&
      session.user.role !== "SUPERADMIN" &&
      existingTask.assigneeId !== session.user.id
    ) {
      return NextResponse.json(
        { error: "You don't have permission to update this task" },
        { status: 403 }
      )
    }

    // Get project to check lock status
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, type: true, status: true }
    })

    // Check if reverting DONE status
    if (
      existingTask.status === TaskStatus.DONE &&
      updates.status !== undefined &&
      updates.status !== TaskStatus.DONE
    ) {
      const canRevert = await canRevertTaskDone(taskId)
      if (!canRevert) {
        return NextResponse.json(
          {
            error: "No se puede revertir el estado DONE: El proyecto está publicado y bloqueado"
          },
          { status: 403 }
        )
      }
    }

    // Check if modifying dates on locked project
    const isModifyingDates = updates.startDate !== undefined || updates.endDate !== undefined
    if (isModifyingDates && project && areProjectDatesLocked(project)) {
      return NextResponse.json(
        {
          error: "No se pueden modificar las fechas: El proyecto está publicado y bloqueado"
        },
        { status: 403 }
      )
    }

    // Check if task has children
    const hasChildren = existingTask._count.subtasks > 0

    // Prepare update data
    const updateData: any = {}

    if (updates.name !== undefined) updateData.name = updates.name
    if (updates.description !== undefined)
      updateData.description = updates.description
    // WBS code is auto-generated and updated only via reorder endpoint
    if (updates.status !== undefined) updateData.status = updates.status
    if (updates.priority !== undefined) updateData.priority = updates.priority
    if (updates.startDate !== undefined)
      updateData.startDate = updates.startDate ? new Date(updates.startDate) : null
    if (updates.endDate !== undefined)
      updateData.endDate = updates.endDate ? new Date(updates.endDate) : null
    if (updates.assigneeId !== undefined)
      updateData.assigneeId = updates.assigneeId
    if (updates.clientId !== undefined)
      updateData.clientId = updates.clientId
    if (updates.contactId !== undefined)
      updateData.contactId = updates.contactId
    if (updates.requestedById !== undefined)
      updateData.requestedById = updates.requestedById
    // Only allow manual progress update if task has no children
    if (updates.progress !== undefined && !hasChildren) {
      updateData.progress = updates.progress
    }
    if (updates.order !== undefined) updateData.order = updates.order
    if (updates.parentTaskId !== undefined)
      updateData.parentTaskId = updates.parentTaskId

    // Business logic: When child grows beyond parent, extend parent to accommodate child
    // This allows children to grow naturally and parent timeline adjusts automatically
    if (existingTask.parentTaskId && (updateData.startDate || updateData.endDate)) {
      // Get the final dates for this child task
      const finalStartDate = updateData.startDate || existingTask.startDate
      const finalEndDate = updateData.endDate || existingTask.endDate

      if (finalStartDate && finalEndDate) {
        // Fetch parent task to check if we need to extend it
        const parentTask = await prisma.task.findUnique({
          where: { id: existingTask.parentTaskId },
          select: { id: true, startDate: true, endDate: true },
        })

        if (parentTask && parentTask.startDate && parentTask.endDate) {
          const childStart = new Date(finalStartDate)
          const childEnd = new Date(finalEndDate)
          const parentStart = new Date(parentTask.startDate)
          const parentEnd = new Date(parentTask.endDate)

          let needsParentUpdate = false
          let newParentStart = parentStart
          let newParentEnd = parentEnd

          // Extend parent start if child starts earlier
          if (childStart < parentStart) {
            newParentStart = childStart
            needsParentUpdate = true
            console.log(`Extending parent start date to accommodate child: ${childStart.toISOString()}`)
          }

          // Extend parent end if child ends later
          if (childEnd > parentEnd) {
            newParentEnd = childEnd
            needsParentUpdate = true
            console.log(`Extending parent end date to accommodate child: ${childEnd.toISOString()}`)
          }

          // Update parent if needed
          if (needsParentUpdate) {
            await prisma.task.update({
              where: { id: parentTask.id },
              data: {
                startDate: newParentStart,
                endDate: newParentEnd,
              },
            })
            console.log(`Parent task ${parentTask.id} extended to: ${newParentStart.toISOString()} - ${newParentEnd.toISOString()}`)
          }
        }
      }
    }

    // Business logic: Sync status and progress
    // Rule 1: If status is changed to TODO, reset progress to 0
    if (updates.status === "TODO" && existingTask.status !== "TODO") {
      updateData.progress = 0
      updateData.completedAt = null
    }

    // Rule 2: If progress is set to 100, change status to DONE
    if (updates.progress === 100 && !hasChildren) {
      updateData.status = "DONE"
      updateData.completedAt = new Date()
    }

    // Rule 3: If status is TODO and progress is being set to 100, move to DONE instead
    const finalStatus = updateData.status !== undefined ? updateData.status : existingTask.status
    const finalProgress = updateData.progress !== undefined ? updateData.progress : existingTask.progress
    if (finalStatus === "TODO" && finalProgress === 100) {
      updateData.status = "DONE"
      updateData.completedAt = new Date()
    }

    // Handle task completion cascade
    let completionResult = null
    if (updates.status === "DONE" && existingTask.status !== "DONE") {
      // Use new completion handler which sets completedAt and cascades to subtasks
      completionResult = await handleTaskCompletion(taskId)
      // Parent progress will be 100 since all children are now 100
      updateData.progress = 100
    }

    // Handle status changes that cascade to children (for non-DONE statuses)
    if (updates.status !== undefined && existingTask.status !== updates.status && hasChildren && updates.status !== "DONE") {
      // Cascade BLOCKED status to all children
      if (updates.status === "BLOCKED") {
        const markChildrenBlocked = async (parentId: string) => {
          const children = await prisma.task.findMany({
            where: { parentTaskId: parentId, deletedAt: null },
          })

          for (const child of children) {
            // Recursively mark grandchildren
            await markChildrenBlocked(child.id)

            // Mark this child as BLOCKED
            await prisma.task.update({
              where: { id: child.id },
              data: {
                status: "BLOCKED",
              },
            })
          }
        }

        await markChildrenBlocked(taskId)
      }
    }

    // Handle single task status changes (no children)
    if (updates.status === "DONE" && existingTask.status !== "DONE" && !hasChildren) {
      updateData.completedAt = new Date()
      updateData.progress = 100
    } else if (updates.status !== "DONE" && existingTask.status === "DONE") {
      updateData.completedAt = null
    }

    // Update the task
    const task = await prisma.task.update({
      where: { id: taskId },
      data: updateData,
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
          },
        },
      },
    })

    // Business logic: Cascade date constraints to children when parent dates change
    // If this task has children and its dates were updated, constrain all descendants
    const datesChanged = (updateData.startDate !== undefined || updateData.endDate !== undefined)
    if (hasChildren && datesChanged && task.startDate && task.endDate) {
      console.log(`Parent task dates updated, constraining children to: ${task.startDate} - ${task.endDate}`)
      await constrainChildrenDatesRecursive(
        task.id,
        new Date(task.startDate),
        new Date(task.endDate)
      )
    }

    // Update parent progress if this task has a parent and progress/status was affected
    // Trigger parent update if:
    // 1. This task's progress changed (for leaf tasks without children)
    // 2. This task's status changed (which might affect parent completion)
    const progressChanged = !hasChildren && updates.progress !== undefined
    const statusChanged = updates.status !== undefined && existingTask.status !== updates.status

    if (task.parentTaskId && (progressChanged || statusChanged)) {
      await updateParentProgressRecursive(task.id)
    }

    return NextResponse.json({ task, completionResult })
  } catch (error) {
    console.error("Error updating task:", error)
    return NextResponse.json(
      { error: "Failed to update task" },
      { status: 500 }
    )
  }
}

// DELETE /api/projects/[id]/tasks - Soft delete a task
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only ADMIN and SUPERVISOR can delete tasks
    if (
      session.user.role !== "ADMIN" &&
      session.user.role !== "SUPERVISOR" &&
      session.user.role !== "SUPERADMIN"
    ) {
      return NextResponse.json(
        { error: "Only administrators and supervisors can delete tasks" },
        { status: 403 }
      )
    }

    const { id: projectId } = await params
    const { searchParams } = new URL(request.url)
    const taskId = searchParams.get("taskId")

    if (!taskId) {
      return NextResponse.json(
        { error: "Task ID is required" },
        { status: 400 }
      )
    }

    // Verify task exists and belongs to project
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        projectId,
        deletedAt: null,
      },
      include: {
        subtasks: {
          where: { deletedAt: null },
        },
      },
    })

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 })
    }

    // Store parent task ID before deletion for progress update
    const parentTaskId = task.parentTaskId

    // Soft delete the task and all its subtasks
    const now = new Date()
    await prisma.$transaction(async (tx) => {
      // Delete all subtasks recursively
      const deleteSubtasks = async (parentId: string) => {
        const children = await tx.task.findMany({
          where: { parentTaskId: parentId, deletedAt: null },
        })

        for (const child of children) {
          await deleteSubtasks(child.id)
          await tx.task.update({
            where: { id: child.id },
            data: { deletedAt: now },
          })
        }
      }

      await deleteSubtasks(taskId)

      // Delete the parent task
      await tx.task.update({
        where: { id: taskId },
        data: { deletedAt: now },
      })
    })

    // Update parent progress after deletion
    if (parentTaskId) {
      // Create a temporary task object with the parent ID to trigger recursive update
      const tempTask = await prisma.task.findFirst({
        where: { parentTaskId, deletedAt: null },
      })

      if (tempTask) {
        await updateParentProgressRecursive(tempTask.id)
      } else {
        // No children left, reset parent progress to 0
        await prisma.task.update({
          where: { id: parentTaskId },
          data: { progress: 0 },
        })
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting task:", error)
    return NextResponse.json(
      { error: "Failed to delete task" },
      { status: 500 }
    )
  }
}
