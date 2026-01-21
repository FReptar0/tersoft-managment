import { PrismaClient, TaskStatus, TaskPriority, Task, User, Project, UserRole } from "@prisma/client"
import { startOfDay, endOfDay, addDays, startOfWeek, endOfWeek, format, differenceInDays } from "date-fns"
import { es } from "date-fns/locale"

/**
 * Cron Utilities for Task Notification System
 *
 * This module provides date calculation helpers, task query functions,
 * and Spanish localization utilities for the automated notification system.
 */

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export type TaskWithRelations = Task & {
  assignee: {
    id: string
    name: string
    email: string
    role: string
  } | null
  project: {
    id: string
    name: string
  }
}

export type TasksByAssignee = Map<string, TaskWithRelations[]>

// ============================================================================
// CONSTANTS
// ============================================================================

/**
 * Filter for active tasks that should receive notifications
 * - Not completed (DONE) or cancelled
 * - Not soft-deleted
 * - Has an assigned user
 */
export const ACTIVE_TASK_FILTER = {
  status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
  deletedAt: null,
  assigneeId: { not: null },
}

/**
 * Roles that should NOT receive task notifications
 * CLIENT users are managed separately via the clients page
 */
export const EXCLUDED_NOTIFICATION_ROLES: UserRole[] = [UserRole.CLIENT]

/**
 * Roles that receive executive summaries
 */
export const EXECUTIVE_ROLES: UserRole[] = [UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.SUPERVISOR]

// ============================================================================
// DATE UTILITY FUNCTIONS
// ============================================================================

/**
 * Gets the start of day (00:00:00) for a given date in local timezone
 */
export function getStartOfDay(date: Date): Date {
  return startOfDay(date)
}

/**
 * Gets the end of day (23:59:59.999) for a given date in local timezone
 */
export function getEndOfDay(date: Date): Date {
  return endOfDay(date)
}

/**
 * Gets the date range for tomorrow (start and end of tomorrow)
 * Used for "day before due date" reminders
 */
export function getTomorrowRange(): { gte: Date; lte: Date } {
  const tomorrow = addDays(new Date(), 1)
  return {
    gte: getStartOfDay(tomorrow),
    lte: getEndOfDay(tomorrow),
  }
}

/**
 * Gets the date range for today (start and end of today)
 * Used for "due today" reminders
 */
export function getTodayRange(): { gte: Date; lte: Date } {
  const today = new Date()
  return {
    gte: getStartOfDay(today),
    lte: getEndOfDay(today),
  }
}

/**
 * Gets the date range for the current week (Monday to Sunday)
 * Used for weekly summary emails
 */
export function getWeekRange(): { gte: Date; lte: Date } {
  const now = new Date()
  return {
    gte: startOfWeek(now, { weekStartsOn: 1 }), // Monday
    lte: endOfWeek(now, { weekStartsOn: 1 }), // Sunday
  }
}

/**
 * Gets the date range for next 7 days from today
 * Used for "tasks due this week" in weekly summaries
 */
export function getNext7DaysRange(): { gte: Date; lte: Date } {
  const today = new Date()
  return {
    gte: getStartOfDay(today),
    lte: getEndOfDay(addDays(today, 7)),
  }
}

/**
 * Gets the threshold for overdue tasks (before start of today)
 * Used for finding delayed tasks
 */
export function getOverdueThreshold(): { lt: Date } {
  return {
    lt: getStartOfDay(new Date()),
  }
}

/**
 * Formats a date range as Spanish text for email subjects
 * Example: "20 - 26 de enero de 2026"
 */
export function getWeekDateRange(): string {
  const { gte, lte } = getWeekRange()
  const startDay = format(gte, "d", { locale: es })
  const endFormatted = format(lte, "d 'de' MMMM 'de' yyyy", { locale: es })
  return `${startDay} - ${endFormatted}`
}

/**
 * Calculates how many days a task is overdue
 * Returns 0 if not overdue
 */
export function calculateDaysOverdue(endDate: Date): number {
  const today = getStartOfDay(new Date())
  const taskEndDate = getStartOfDay(new Date(endDate))
  const diff = differenceInDays(today, taskEndDate)
  return diff > 0 ? diff : 0
}

// ============================================================================
// SPANISH LOCALIZATION FUNCTIONS
// ============================================================================

/**
 * Spanish labels for task statuses
 */
const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "Por Hacer",
  IN_PROGRESS: "En Progreso",
  BLOCKED: "Bloqueada",
  REVIEW: "En Revisión",
  DONE: "Completada",
  CANCELLED: "Cancelada",
}

/**
 * Spanish labels for task priorities
 */
const PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Baja",
  MEDIUM: "Media",
  HIGH: "Alta",
  URGENT: "Urgente",
}

/**
 * Gets the Spanish label for a task status
 */
export function getStatusLabel(status: TaskStatus): string {
  return STATUS_LABELS[status] || status
}

/**
 * Gets the Spanish label for a task priority
 */
export function getPriorityLabel(priority: TaskPriority): string {
  return PRIORITY_LABELS[priority] || priority
}

/**
 * Gets the color code for a priority level (for email styling)
 */
export function getPriorityColor(priority: TaskPriority): string {
  const colors: Record<TaskPriority, string> = {
    LOW: "#6c757d", // Gray
    MEDIUM: "#0d6efd", // Blue
    HIGH: "#ffc107", // Yellow/Orange
    URGENT: "#dc3545", // Red
  }
  return colors[priority] || "#6c757d"
}

/**
 * Gets the background color for a priority badge
 */
export function getPriorityBgColor(priority: TaskPriority): string {
  const colors: Record<TaskPriority, string> = {
    LOW: "#f8f9fa", // Light gray
    MEDIUM: "#cfe2ff", // Light blue
    HIGH: "#fff3cd", // Light yellow
    URGENT: "#f8d7da", // Light red
  }
  return colors[priority] || "#f8f9fa"
}

/**
 * Formats a date in Spanish for display in emails
 * Example: "lunes, 20 de enero de 2026"
 */
export function formatDateSpanish(date: Date): string {
  return format(new Date(date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })
}

/**
 * Formats a date in short Spanish format
 * Example: "20 de enero"
 */
export function formatDateShortSpanish(date: Date): string {
  return format(new Date(date), "d 'de' MMMM", { locale: es })
}

/**
 * Gets a human-readable overdue message in Spanish
 */
export function getOverdueMessage(endDate: Date): string {
  const daysOverdue = calculateDaysOverdue(endDate)

  if (daysOverdue === 0) {
    return "Vence hoy"
  } else if (daysOverdue === 1) {
    return "Venció ayer (1 día de retraso)"
  } else {
    return `Venció hace ${daysOverdue} días`
  }
}

// ============================================================================
// TASK QUERY FUNCTIONS
// ============================================================================

/**
 * Gets all tasks due tomorrow
 * Used for "day before" reminder emails
 */
export async function getDueTomorrowTasks(
  prisma: PrismaClient
): Promise<TaskWithRelations[]> {
  const { gte, lte } = getTomorrowRange()

  const tasks = await prisma.task.findMany({
    where: {
      ...ACTIVE_TASK_FILTER,
      endDate: {
        gte,
        lte,
      },
      assignee: {
        role: { notIn: EXCLUDED_NOTIFICATION_ROLES },
        deletedAt: null,
      },
    },
    include: {
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
      project: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  })

  return tasks as TaskWithRelations[]
}

/**
 * Gets all tasks due today
 * Used for "due date" reminder emails
 */
export async function getDueTodayTasks(
  prisma: PrismaClient
): Promise<TaskWithRelations[]> {
  const { gte, lte } = getTodayRange()

  const tasks = await prisma.task.findMany({
    where: {
      ...ACTIVE_TASK_FILTER,
      endDate: {
        gte,
        lte,
      },
      assignee: {
        role: { notIn: EXCLUDED_NOTIFICATION_ROLES },
        deletedAt: null,
      },
    },
    include: {
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
      project: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  })

  return tasks as TaskWithRelations[]
}

/**
 * Gets all delayed/overdue tasks (past due date, not completed)
 * Used for weekly summary emails
 */
export async function getDelayedTasks(
  prisma: PrismaClient
): Promise<TaskWithRelations[]> {
  const { lt } = getOverdueThreshold()

  const tasks = await prisma.task.findMany({
    where: {
      ...ACTIVE_TASK_FILTER,
      endDate: {
        not: null,
        lt,
      },
      assignee: {
        role: { notIn: EXCLUDED_NOTIFICATION_ROLES },
        deletedAt: null,
      },
    },
    include: {
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
      project: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      endDate: "asc", // Oldest overdue first
    },
  })

  return tasks as TaskWithRelations[]
}

/**
 * Gets all tasks due in the next 7 days (current week)
 * Used for weekly summary emails
 */
export async function getDueThisWeekTasks(
  prisma: PrismaClient
): Promise<TaskWithRelations[]> {
  const { gte, lte } = getNext7DaysRange()

  const tasks = await prisma.task.findMany({
    where: {
      ...ACTIVE_TASK_FILTER,
      endDate: {
        gte,
        lte,
      },
      assignee: {
        role: { notIn: EXCLUDED_NOTIFICATION_ROLES },
        deletedAt: null,
      },
    },
    include: {
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
      project: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      endDate: "asc", // Soonest due first
    },
  })

  return tasks as TaskWithRelations[]
}

// ============================================================================
// GROUPING AND AGGREGATION FUNCTIONS
// ============================================================================

/**
 * Groups tasks by their assignee
 * Returns a Map where keys are user IDs and values are arrays of tasks
 * Useful for sending one email per user with all their tasks
 */
export function groupTasksByAssignee(tasks: TaskWithRelations[]): TasksByAssignee {
  const grouped = new Map<string, TaskWithRelations[]>()

  for (const task of tasks) {
    if (!task.assignee) continue

    const userId = task.assignee.id
    if (!grouped.has(userId)) {
      grouped.set(userId, [])
    }
    grouped.get(userId)!.push(task)
  }

  return grouped
}

/**
 * Groups tasks by their project
 * Useful for project-level statistics
 */
export function groupTasksByProject(tasks: TaskWithRelations[]): Map<string, TaskWithRelations[]> {
  const grouped = new Map<string, TaskWithRelations[]>()

  for (const task of tasks) {
    const projectId = task.project.id
    if (!grouped.has(projectId)) {
      grouped.set(projectId, [])
    }
    grouped.get(projectId)!.push(task)
  }

  return grouped
}

// ============================================================================
// ENVIRONMENT URL HELPERS
// ============================================================================

/**
 * Gets the base URL for the application
 * Used for generating links in emails
 */
export function getBaseUrl(): string {
  return (
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    process.env.VERCEL_URL ||
    "http://localhost:3000"
  )
}

/**
 * Gets the full URL for a project page
 */
export function getProjectUrl(projectId: string): string {
  return `${getBaseUrl()}/dashboard/projects/${projectId}`
}

/**
 * Gets the full URL for the dashboard
 */
export function getDashboardUrl(): string {
  return `${getBaseUrl()}/dashboard`
}

/**
 * Gets the full URL for the tasks page
 */
export function getTasksUrl(): string {
  return `${getBaseUrl()}/dashboard/tasks`
}
