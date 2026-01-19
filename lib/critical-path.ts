/**
 * Critical Path Method (CPM) Implementation
 *
 * Calculates the critical path for a project using the forward and backward pass algorithm.
 * The critical path is the longest sequence of dependent tasks that determines the minimum
 * project duration. Tasks on the critical path have zero slack (float) - any delay in these
 * tasks will delay the entire project.
 */

export type DependencyType = "FINISH_TO_START" | "START_TO_START" | "FINISH_TO_FINISH" | "START_TO_FINISH"

export type TaskNode = {
  id: string
  name: string
  wbsCode: string | null
  duration: number // days
  startDate: Date | null
  endDate: Date | null
  predecessors: Array<{
    id: string
    type: DependencyType
    lag: number
  }>
  successors: Array<{
    id: string
    type: DependencyType
    lag: number
  }>
}

export type TaskMetrics = {
  earlyStart: Date
  earlyFinish: Date
  lateStart: Date
  lateFinish: Date
  slack: number // days of float
  isCritical: boolean
}

export type CriticalPathResult = {
  criticalPath: string[] // Array of task IDs on critical path
  taskMetrics: Record<string, TaskMetrics> // Metrics for each task
  projectDuration: number // total days
  projectStartDate: Date
  projectEndDate: Date
}

/**
 * Helper function to add days to a date
 */
function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

/**
 * Helper function to subtract days from a date
 */
function subtractDays(date: Date, days: number): Date {
  return addDays(date, -days)
}

/**
 * Calculate days between two dates
 */
function daysBetween(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
}

/**
 * Calculate the critical path for a set of tasks
 *
 * Algorithm:
 * 1. Forward Pass: Calculate Early Start (ES) and Early Finish (EF) for each task
 * 2. Backward Pass: Calculate Late Start (LS) and Late Finish (LF) for each task
 * 3. Calculate Slack: Slack = LS - ES (or LF - EF)
 * 4. Identify Critical Path: Tasks with zero slack
 *
 * @param tasks - Array of task nodes with dependency information
 * @returns Critical path analysis results
 */
export function calculateCriticalPath(tasks: TaskNode[]): CriticalPathResult {
  // Filter out tasks without dates - they can't participate in critical path
  // Also filter out tasks with negative duration (end date before start date)
  const validTasks = tasks.filter((t) => t.startDate && t.endDate && t.duration > 0)

  if (validTasks.length === 0) {
    return {
      criticalPath: [],
      taskMetrics: {},
      projectDuration: 0,
      projectStartDate: new Date(),
      projectEndDate: new Date(),
    }
  }

  // Step 1: Build task map for quick lookup
  const taskMap = new Map(validTasks.map((t) => [t.id, t]))
  const validTaskIds = new Set(validTasks.map((t) => t.id))

  // Step 2: Clean up dependencies - remove references to invalid tasks
  validTasks.forEach((task) => {
    task.predecessors = task.predecessors.filter((pred) => validTaskIds.has(pred.id))
    task.successors = task.successors.filter((succ) => validTaskIds.has(succ.id))
  })

  // Step 3: Forward Pass - Calculate Early Start/Finish
  const ES = new Map<string, Date>()
  const EF = new Map<string, Date>()

  function calculateEarlyDates(taskId: string) {
    if (ES.has(taskId)) return // Already calculated

    const task = taskMap.get(taskId)!

    if (task.predecessors.length === 0) {
      // No predecessors - can start at its scheduled start date
      ES.set(taskId, task.startDate!)
      EF.set(taskId, addDays(task.startDate!, task.duration))
      return
    }

    // Must wait for all predecessors
    let maxEarlyStart = new Date(0)

    for (const pred of task.predecessors) {
      // Recursively ensure predecessor dates are calculated
      if (!EF.has(pred.id)) {
        calculateEarlyDates(pred.id)
      }

      const predTask = taskMap.get(pred.id)
      if (!predTask) continue // Skip if predecessor not in valid tasks

      const predFinish = EF.get(pred.id)!

      let possibleStart: Date

      switch (pred.type) {
        case "FINISH_TO_START":
          // This task starts after predecessor finishes + lag
          possibleStart = addDays(predFinish, pred.lag)
          break

        case "START_TO_START":
          // This task starts when predecessor starts + lag
          const predStart = ES.get(pred.id)!
          possibleStart = addDays(predStart, pred.lag)
          break

        case "FINISH_TO_FINISH":
          // This task finishes when predecessor finishes + lag
          // So it starts: predecessor finish + lag - this task's duration
          possibleStart = addDays(subtractDays(predFinish, task.duration), pred.lag)
          break

        case "START_TO_FINISH":
          // This task finishes when predecessor starts + lag
          // So it starts: predecessor start + lag - this task's duration
          const predStartSF = ES.get(pred.id)!
          possibleStart = addDays(subtractDays(predStartSF, task.duration), pred.lag)
          break

        default:
          possibleStart = predFinish
      }

      if (possibleStart > maxEarlyStart) {
        maxEarlyStart = possibleStart
      }
    }

    ES.set(taskId, maxEarlyStart)
    EF.set(taskId, addDays(maxEarlyStart, task.duration))
  }

  // Calculate early dates for all tasks
  validTasks.forEach((t) => calculateEarlyDates(t.id))

  // Step 4: Determine project end date (max EF of all tasks)
  const projectEndDate = new Date(Math.max(...Array.from(EF.values()).map((d) => d.getTime())))

  const projectStartDate = new Date(Math.min(...Array.from(ES.values()).map((d) => d.getTime())))

  // Step 5: Backward Pass - Calculate Late Start/Finish
  const LS = new Map<string, Date>()
  const LF = new Map<string, Date>()

  function calculateLateDates(taskId: string) {
    if (LS.has(taskId)) return // Already calculated

    const task = taskMap.get(taskId)!

    if (task.successors.length === 0) {
      // No successors - must finish by project end
      LF.set(taskId, projectEndDate)
      LS.set(taskId, subtractDays(projectEndDate, task.duration))
      return
    }

    // Must finish before earliest successor needs to start
    let minLateFinish = new Date(projectEndDate)

    for (const succ of task.successors) {
      if (!LS.has(succ.id)) {
        calculateLateDates(succ.id)
      }

      const succTask = taskMap.get(succ.id)
      if (!succTask) continue // Skip if successor not in valid tasks

      const succStart = LS.get(succ.id)!
      const succFinish = LF.get(succ.id)!

      let possibleFinish: Date

      switch (succ.type) {
        case "FINISH_TO_START":
          // This task must finish before successor starts - lag
          possibleFinish = subtractDays(succStart, succ.lag)
          break

        case "START_TO_START":
          // This task must start when successor starts - lag
          // So it finishes: successor start - lag + this task's duration
          possibleFinish = addDays(subtractDays(succStart, succ.lag), task.duration)
          break

        case "FINISH_TO_FINISH":
          // This task must finish when successor finishes - lag
          possibleFinish = subtractDays(succFinish, succ.lag)
          break

        case "START_TO_FINISH":
          // This task finishes when successor starts - lag
          possibleFinish = subtractDays(succStart, succ.lag)
          break

        default:
          possibleFinish = subtractDays(succStart, succ.lag)
      }

      if (possibleFinish < minLateFinish) {
        minLateFinish = possibleFinish
      }
    }

    LF.set(taskId, minLateFinish)
    LS.set(taskId, subtractDays(minLateFinish, task.duration))
  }

  // Calculate late dates for all tasks
  validTasks.forEach((t) => calculateLateDates(t.id))

  // Step 6: Calculate Slack and Identify Critical Path
  const taskMetrics: Record<string, TaskMetrics> = {}
  const criticalPath: string[] = []

  for (const task of validTasks) {
    const es = ES.get(task.id)!
    const ef = EF.get(task.id)!
    const ls = LS.get(task.id)!
    const lf = LF.get(task.id)!

    const slack = daysBetween(es, ls) // Days of float

    // A task is critical if it has zero or near-zero slack
    const isCritical = Math.abs(slack) < 0.5

    if (isCritical) {
      criticalPath.push(task.id)
    }

    taskMetrics[task.id] = {
      earlyStart: es,
      earlyFinish: ef,
      lateStart: ls,
      lateFinish: lf,
      slack: Math.max(0, slack), // Don't show negative slack
      isCritical,
    }
  }

  const projectDuration = daysBetween(projectStartDate, projectEndDate)

  return {
    criticalPath,
    taskMetrics,
    projectDuration,
    projectStartDate,
    projectEndDate,
  }
}
