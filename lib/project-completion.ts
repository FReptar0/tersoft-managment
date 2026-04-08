import { prisma } from "@/lib/prisma"
import { TaskStatus } from "@prisma/client"

export interface ProjectCompletionCheck {
  allTasksComplete: boolean
  totalTasks: number
  completedTasks: number
  cancelledTasks: number
  remainingTasks: number
  suggestedRealFinishDate: Date | null
}

/**
 * Checks if all project tasks are complete and suggests realFinishDate
 */
export async function checkProjectCompletion(
  projectId: string
): Promise<ProjectCompletionCheck> {
  const tasks = await prisma.task.findMany({
    where: {
      projectId,
      deletedAt: null
    },
    select: {
      id: true,
      status: true
    }
  })

  const totalTasks = tasks.length
  const completedTasks = tasks.filter((t) => t.status === TaskStatus.DONE).length
  const cancelledTasks = tasks.filter((t) => t.status === TaskStatus.CANCELLED).length
  const remainingTasks = totalTasks - completedTasks - cancelledTasks

  const allTasksComplete =
    totalTasks > 0 &&
    tasks.every(
      (t) => t.status === TaskStatus.DONE || t.status === TaskStatus.CANCELLED
    )

  return {
    allTasksComplete,
    totalTasks,
    completedTasks,
    cancelledTasks,
    remainingTasks,
    suggestedRealFinishDate: allTasksComplete ? new Date() : null
  }
}

/**
 * Sets the real finish date for a project (manual confirmation)
 */
export async function setProjectRealFinishDate(
  projectId: string,
  realFinishDate: Date
) {
  // Verify all tasks are complete
  const completion = await checkProjectCompletion(projectId)

  if (!completion.allTasksComplete) {
    throw new Error(
      `No se puede establecer la fecha real de finalización: ${completion.remainingTasks} tarea(s) pendiente(s)`
    )
  }

  // Update project
  await prisma.project.update({
    where: { id: projectId },
    data: {
      realFinishDate,
      status: "COMPLETED" // Optionally auto-transition to COMPLETED
    }
  })

  return { success: true, realFinishDate }
}
