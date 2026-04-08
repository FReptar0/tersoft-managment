/**
 * WBS (Work Breakdown Structure) utility functions
 * for automatic code generation and validation
 */

type Task = {
  id: string
  wbsCode: string | null
  parentTaskId: string | null
}

/**
 * Validates WBS code format (numbers and dots only, e.g., "1", "1.1", "1.1.1")
 */
export function validateWbsCode(code: string): boolean {
  const WBS_CODE_REGEX = /^(\d+\.)*\d+$/
  return WBS_CODE_REGEX.test(code)
}

/**
 * Generates the next available WBS code based on existing tasks
 * @param existingTasks - All tasks in the project
 * @param parentTaskId - ID of parent task (null for root level)
 * @returns Next available WBS code (e.g., "1", "1.1", "1.1.1")
 */
export function generateNextWbsCode(
  existingTasks: Task[],
  parentTaskId: string | null
): string {
  if (!parentTaskId) {
    // Root level - find highest number among root tasks
    const rootTasks = existingTasks.filter((t) => !t.parentTaskId)
    const maxNumber = Math.max(
      0,
      ...rootTasks.map((t) => {
        if (!t.wbsCode) return 0
        const match = t.wbsCode.match(/^(\d+)$/)
        return match ? parseInt(match[1]) : 0
      })
    )
    return `${maxNumber + 1}`
  } else {
    // Subtask level - find parent WBS and highest child number
    const parentTask = existingTasks.find((t) => t.id === parentTaskId)

    if (!parentTask?.wbsCode) {
      // Parent has no WBS code - shouldn't happen but fallback
      return "1.1"
    }

    // Find all siblings (tasks with same parent)
    const siblings = existingTasks.filter((t) => t.parentTaskId === parentTaskId)
    const parentWbs = parentTask.wbsCode

    // Find highest number among siblings
    const maxNumber = Math.max(
      0,
      ...siblings.map((t) => {
        if (!t.wbsCode) return 0
        // Match pattern like "1.1.X" where X is the child number
        const pattern = new RegExp(`^${parentWbs.replace(/\./g, "\\.")}\\.(\\d+)$`)
        const match = t.wbsCode.match(pattern)
        return match ? parseInt(match[1]) : 0
      })
    )

    return `${parentWbs}.${maxNumber + 1}`
  }
}

/**
 * Validates that subtask dates fall within parent task date range
 * @param subtaskStart - Subtask Fecha de inicio
 * @param subtaskEnd - Subtask Fecha de cierre
 * @param parentStart - Parent task Fecha de inicio
 * @param parentEnd - Parent task Fecha de cierre
 * @returns Error message if invalid, null if valid
 */
export function validateSubtaskDates(
  subtaskStart: Date | null,
  subtaskEnd: Date | null,
  parentStart: Date | null,
  parentEnd: Date | null
): string | null {
  // If parent has no dates, no validation needed
  if (!parentStart && !parentEnd) {
    return null
  }

  // Normalize dates to compare only date parts (ignore time)
  const normalizeDate = (date: Date) => {
    const d = new Date(date)
    d.setHours(0, 0, 0, 0)
    return d
  }

  // If subtask has Fecha de inicio and parent has Fecha de inicio
  if (subtaskStart && parentStart) {
    const subStart = normalizeDate(subtaskStart)
    const parStart = normalizeDate(parentStart)
    if (subStart < parStart) {
      return `La fecha de inicio de la subtarea debe ser igual o posterior a la fecha de inicio de la tarea padre (${parentStart.toLocaleDateString('es-ES')})`
    }
  }

  // If subtask has Fecha de cierre and parent has Fecha de cierre
  if (subtaskEnd && parentEnd) {
    const subEnd = normalizeDate(subtaskEnd)
    const parEnd = normalizeDate(parentEnd)
    if (subEnd > parEnd) {
      return `La Fecha de cierre de la subtarea debe ser igual o anterior a la Fecha de cierre de la tarea padre (${parentEnd.toLocaleDateString('es-ES')})`
    }
  }

  // Additional check: subtask start must not be after parent end
  if (subtaskStart && parentEnd) {
    const subStart = normalizeDate(subtaskStart)
    const parEnd = normalizeDate(parentEnd)
    if (subStart > parEnd) {
      return `La fecha de inicio de la subtarea debe ser igual o anterior a la Fecha de cierre de la tarea padre (${parentEnd.toLocaleDateString('es-ES')})`
    }
  }

  // Additional check: subtask end must not be before parent start
  if (subtaskEnd && parentStart) {
    const subEnd = normalizeDate(subtaskEnd)
    const parStart = normalizeDate(parentStart)
    if (subEnd < parStart) {
      return `La Fecha de cierre de la subtarea debe ser igual o posterior a la fecha de inicio de la tarea padre (${parentStart.toLocaleDateString('es-ES')})`
    }
  }

  return null
}

/**
 * Renumbers all tasks after a drag-and-drop reorder
 * Updates WBS codes to reflect new order
 * @param tasks - All tasks in project
 * @param reorderedTasks - Tasks in new order
 * @returns Updated tasks with new WBS codes
 */
export function renumberTasksAfterReorder(
  tasks: Task[],
  reorderedTaskIds: string[]
): Map<string, string> {
  // Map of taskId -> new WBS code
  const updates = new Map<string, string>()

  // Process tasks level by level
  const processLevel = (parentId: string | null, parentWbs: string | null = null) => {
    // Get tasks at this level in new order
    const levelTasks = reorderedTaskIds
      .map((id) => tasks.find((t) => t.id === id))
      .filter((t) => t && t.parentTaskId === parentId) as Task[]

    levelTasks.forEach((task, index) => {
      const newNumber = index + 1
      const newWbsCode = parentWbs ? `${parentWbs}.${newNumber}` : `${newNumber}`

      if (task.wbsCode !== newWbsCode) {
        updates.set(task.id, newWbsCode)
      }

      // Recursively process children
      processLevel(task.id, newWbsCode)
    })
  }

  processLevel(null)
  return updates
}
