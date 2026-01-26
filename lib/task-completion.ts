import { prisma } from "@/lib/prisma"
import { TaskStatus } from "@prisma/client"

/**
 * Handles task completion cascade logic
 */
export async function handleTaskCompletion(taskId: string) {
  const now = new Date()

  // 1. Get the task with its subtasks and project
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      subtasks: {
        where: { deletedAt: null }
      },
      project: {
        select: {
          id: true,
          type: true,
          status: true
        }
      }
    }
  })

  if (!task) {
    throw new Error("Tarea no encontrada")
  }

  // 2. Set completedAt on the current task
  await prisma.task.update({
    where: { id: taskId },
    data: {
      completedAt: now,
      status: TaskStatus.DONE,
      progress: 100
    }
  })

  // 3. If task has subtasks, cascade DONE status and completedAt
  if (task.subtasks.length > 0) {
    await prisma.task.updateMany({
      where: {
        parentTaskId: taskId,
        deletedAt: null
      },
      data: {
        status: TaskStatus.DONE,
        completedAt: now,
        progress: 100
      }
    })
  }

  // 4. Check if all project tasks are now DONE
  const projectTasks = await prisma.task.findMany({
    where: {
      projectId: task.projectId,
      deletedAt: null
    },
    select: {
      id: true,
      status: true
    }
  })

  const allTasksDone = projectTasks.every(
    (t) => t.status === TaskStatus.DONE || t.status === TaskStatus.CANCELLED
  )

  // 5. If all tasks done, return suggestion to set realFinishDate
  return {
    success: true,
    taskId,
    subtasksUpdated: task.subtasks.length,
    allProjectTasksComplete: allTasksDone,
    suggestedRealFinishDate: allTasksDone ? now : null
  }
}

/**
 * Checks if reverting DONE status is allowed
 */
export async function canRevertTaskDone(taskId: string): Promise<boolean> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: {
        select: {
          type: true,
          status: true
        }
      }
    }
  })

  if (!task) return false

  // Cannot revert if project dates are locked
  const isLocked =
    task.project.type === "IMPLEMENTATION" &&
    task.project.status === "ACTIVE"

  return !isLocked
}
