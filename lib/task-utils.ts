import { prisma } from "@/lib/prisma"
import { parseDate } from "@/lib/time-utils"

/**
 * Calculates the average progress of all child tasks
 * @param parentTaskId - ID of the parent task
 * @returns Average progress (0-100) or null if no children
 */
export async function calculateParentProgress(parentTaskId: string): Promise<number | null> {
  const children = await prisma.task.findMany({
    where: {
      parentTaskId,
      deletedAt: null,
    },
    select: {
      progress: true,
    },
  })

  if (children.length === 0) {
    return null
  }

  const totalProgress = children.reduce((sum, child) => sum + child.progress, 0)
  return Math.round(totalProgress / children.length)
}

/**
 * Updates the progress of a parent task and all its ancestors
 * recursively based on their children's progress
 * Also marks parent as DONE if all children are DONE
 * @param taskId - ID of the task whose parent should be updated
 */
export async function updateParentProgressRecursive(taskId: string): Promise<void> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { parentTaskId: true },
  })

  if (!task?.parentTaskId) {
    return // No parent to update
  }

  // Fetch all children to check progress and status
  const children = await prisma.task.findMany({
    where: {
      parentTaskId: task.parentTaskId,
      deletedAt: null,
    },
    select: {
      progress: true,
      status: true,
    },
  })

  if (children.length === 0) {
    return
  }

  // Calculate average progress
  const totalProgress = children.reduce((sum, child) => sum + child.progress, 0)
  const newProgress = Math.round(totalProgress / children.length)

  // Check if all children are DONE
  const allChildrenDone = children.every((child) => child.status === "DONE")

  // Get current parent status to check if we need to update it
  const parentTask = await prisma.task.findUnique({
    where: { id: task.parentTaskId },
    select: { status: true },
  })

  // Prepare update data
  const updateData: any = { progress: newProgress }

  // If all children are done with 100% progress, mark parent as DONE
  if (allChildrenDone && newProgress === 100) {
    updateData.status = "DONE"
    updateData.completedAt = new Date()
  }
  // If parent was DONE but children are no longer all done, revert to IN_PROGRESS
  else if (parentTask?.status === "DONE" && !allChildrenDone) {
    updateData.status = "IN_PROGRESS"
    updateData.completedAt = null
  }

  await prisma.task.update({
    where: { id: task.parentTaskId },
    data: updateData,
  })

  // Recursively update grandparent
  await updateParentProgressRecursive(task.parentTaskId)
}

/**
 * Constrains all descendant tasks' dates to fit within parent's date boundaries
 * Called when a parent task's dates are updated to ensure children stay within bounds
 * @param parentTaskId - ID of the parent task that was updated
 * @param parentStartDate - New start date of the parent
 * @param parentEndDate - New end date of the parent
 */
export async function constrainChildrenDatesRecursive(
  parentTaskId: string,
  parentStartDate: Date,
  parentEndDate: Date
): Promise<void> {
  // Fetch all direct children
  const children = await prisma.task.findMany({
    where: {
      parentTaskId,
      deletedAt: null,
    },
    select: {
      id: true,
      startDate: true,
      endDate: true,
    },
  })

  // Update each child that falls outside parent boundaries
  for (const child of children) {
    // Skip children without dates
    if (!child.startDate || !child.endDate) continue

    const childStart = parseDate(child.startDate.toString())!
    const childEnd = parseDate(child.endDate.toString())!

    let needsUpdate = false
    let newStartDate = childStart
    let newEndDate = childEnd

    // Constrain child start date to parent boundaries
    if (childStart < parentStartDate) {
      newStartDate = parentStartDate
      needsUpdate = true
    }
    if (childStart > parentEndDate) {
      newStartDate = parentEndDate
      needsUpdate = true
    }

    // Constrain child end date to parent boundaries
    if (childEnd > parentEndDate) {
      newEndDate = parentEndDate
      needsUpdate = true
    }
    if (childEnd < parentStartDate) {
      newEndDate = parentStartDate
      needsUpdate = true
    }

    // Update child if dates were constrained
    if (needsUpdate) {
      await prisma.task.update({
        where: { id: child.id },
        data: {
          startDate: newStartDate,
          endDate: newEndDate,
        },
      })

      // Recursively constrain this child's descendants
      await constrainChildrenDatesRecursive(child.id, newStartDate, newEndDate)
    }
  }
}
