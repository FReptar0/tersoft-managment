import { Resend } from "resend"
import { TaskStatus, TaskPriority } from "@prisma/client"
import {
  getStatusLabel,
  getPriorityLabel,
  getPriorityColor,
  getPriorityBgColor,
  formatDateSpanish,
  formatDateShortSpanish,
  getOverdueMessage,
  getProjectUrl,
  getDashboardUrl,
  getTasksUrl,
  TaskWithRelations,
} from "./cron-utils"
import { sendWithRateLimitAndRetry, sleep } from "./email-rate-limiter"

/**
 * Email Notification Templates
 *
 * This module provides email template functions for the automated notification system.
 * All emails are in Spanish and follow the Nexwork branding.
 */

// TODO: Update email addresses to @nexwork.app when ready to rebrand for external use
// Initialize Resend with API key from environment
const resend = new Resend(process.env.RESEND_API_KEY)

// ============================================================================
// BATCH SENDING UTILITIES
// ============================================================================

// Constants for batch sending
const BATCH_SIZE = 100
const BATCH_DELAY_MS = 1000 // 1 second between batch API calls
const MAX_BATCH_RETRIES = 3
const INITIAL_BATCH_BACKOFF_MS = 2000

/**
 * Sends emails in batches to avoid rate limits
 * Resend allows up to 100 emails per batch request
 * Includes retry logic with exponential backoff for rate limit errors
 */
export async function sendEmailBatch(
  emails: Array<{
    from: string
    to: string
    subject: string
    html: string
  }>
): Promise<{ success: boolean; sent: number; failed: number; errors: any[] }> {
  const results = {
    success: true,
    sent: 0,
    failed: 0,
    errors: [] as any[],
  }

  // Split emails into batches of 100
  for (let i = 0; i < emails.length; i += BATCH_SIZE) {
    const batch = emails.slice(i, i + BATCH_SIZE)
    const batchIndex = Math.floor(i / BATCH_SIZE)
    let batchSent = false

    // Retry loop for this batch
    for (let attempt = 0; attempt < MAX_BATCH_RETRIES && !batchSent; attempt++) {
      try {
        // Resend batch API with rate limit wrapper
        await sendWithRateLimitAndRetry(
          () => resend.batch.send(batch),
          `batch-${batchIndex}`
        )
        results.sent += batch.length
        batchSent = true

        console.log(
          JSON.stringify({
            level: "info",
            service: "email-batch",
            timestamp: new Date().toISOString(),
            message: "Batch sent successfully",
            batchIndex,
            emailCount: batch.length,
          })
        )
      } catch (error) {
        const isRateLimit =
          error &&
          typeof error === "object" &&
          (("statusCode" in error && error.statusCode === 429) ||
            ("message" in error &&
              typeof error.message === "string" &&
              error.message.toLowerCase().includes("rate limit")))

        if (isRateLimit && attempt < MAX_BATCH_RETRIES - 1) {
          const backoff = INITIAL_BATCH_BACKOFF_MS * Math.pow(2, attempt)
          console.warn(
            JSON.stringify({
              level: "warn",
              service: "email-batch",
              timestamp: new Date().toISOString(),
              message: "Batch rate limit hit, retrying",
              batchIndex,
              attempt: attempt + 1,
              backoffMs: backoff,
            })
          )
          await sleep(backoff)
          continue
        }

        console.error(
          JSON.stringify({
            level: "error",
            service: "email-batch",
            timestamp: new Date().toISOString(),
            message: "Batch send failed",
            batchIndex,
            emailCount: batch.length,
            error: error instanceof Error ? error.message : "Unknown error",
          })
        )

        results.failed += batch.length
        results.errors.push({
          batchIndex,
          count: batch.length,
          error: error instanceof Error ? error.message : "Unknown error",
        })
        results.success = false
        batchSent = true // Mark as "handled" to exit retry loop
      }
    }

    // Rate limiting: wait between batches
    if (i + BATCH_SIZE < emails.length) {
      await sleep(BATCH_DELAY_MS)
    }
  }

  return results
}

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export type SendTaskReminderEmailParams = {
  to: string
  taskName: string
  assigneeName: string
  projectName: string
  projectId: string
  endDate: Date
  status: TaskStatus
  priority: TaskPriority
  wbsCode?: string | null
  description?: string | null
  isDueToday: boolean
}

export type SendDailyTasksGroupedEmailParams = {
  to: string
  userName: string
  dueTomorrowTasks: TaskWithRelations[]
  dueTodayTasks: TaskWithRelations[]
}

export type EmailData = {
  from: string
  to: string
  subject: string
  html: string
}

export type SendWeeklySummaryEmailParams = {
  to: string
  userName: string
  delayedTasks: TaskWithRelations[]
  dueThisWeekTasks: TaskWithRelations[]
  weekDateRange: string
}

export type ExecutiveStats = {
  totalProjects: number
  activeProjects: number
  totalTasks: number
  completedTasks: number
  overdueTasks: number
  completionPercentage: number
}

export type ProjectWithOverdue = {
  projectId: string
  projectName: string
  clientName: string
  totalTasks: number
  completedTasks: number
  overdueTasks: number
  completionPercentage: number
}

export type TeamWorkload = {
  userName: string
  email: string
  totalTasks: number
  urgentTasks: number
  highPriorityTasks: number
}

export type SendExecutiveSummaryEmailParams = {
  to: string
  userName: string
  weekDateRange: string
  stats: ExecutiveStats
  projectsWithOverdue: ProjectWithOverdue[]
  teamWorkload: TeamWorkload[]
}

// ============================================================================
// TASK REMINDER EMAIL (DAY BEFORE & DUE DATE)
// ============================================================================

/**
 * Sends a task reminder email to an assignee
 * Can be used for both "day before" and "due today" reminders
 */
export async function sendTaskReminderEmail({
  to,
  taskName,
  assigneeName,
  projectName,
  projectId,
  endDate,
  status,
  priority,
  wbsCode,
  description,
  isDueToday,
}: SendTaskReminderEmailParams): Promise<{ success: boolean; error?: unknown }> {
  try {
    const dateFormatted = formatDateSpanish(endDate)
    const priorityLabel = getPriorityLabel(priority)
    const priorityColor = getPriorityColor(priority)
    const priorityBgColor = getPriorityBgColor(priority)
    const statusLabel = getStatusLabel(status)
    const projectUrl = getProjectUrl(projectId)

    const subject = isDueToday
      ? `⚠️ Tarea vence HOY - ${taskName}`
      : `Recordatorio: Tarea vence mañana - ${taskName}`

    const headerColor = isDueToday ? "#dc3545" : "#ffc107"
    const headerText = isDueToday
      ? "⚠️ Tarea Vence HOY"
      : "📅 Recordatorio de Tarea"

    const dueDateMessage = isDueToday
      ? "Esta tarea vence <strong>HOY</strong>"
      : "Esta tarea vence <strong>mañana</strong>"

    await sendWithRateLimitAndRetry(() => resend.emails.send({
      from: "Nexwork <noreply@tersoft.mx>",
      to,
      subject,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${subject}</title>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f4f4f4; padding: 20px; border-radius: 10px;">
              <h1 style="color: ${headerColor}; margin-bottom: 20px;">${headerText}</h1>

              <p>Hola <strong>${assigneeName}</strong>,</p>

              <p>${dueDateMessage}:</p>

              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid ${headerColor};">
                <h2 style="color: #428BCA; margin-top: 0; font-size: 18px;">${taskName}</h2>

                ${wbsCode ? `<p style="margin: 5px 0; color: #666; font-size: 14px;"><strong>Código WBS:</strong> ${wbsCode}</p>` : ""}

                <p style="margin: 10px 0;">
                  <strong>Proyecto:</strong> ${projectName}
                </p>

                <p style="margin: 10px 0;">
                  <strong>Fecha de vencimiento:</strong> ${dateFormatted}
                </p>

                <p style="margin: 10px 0;">
                  <strong>Estado:</strong> ${statusLabel}
                </p>

                <p style="margin: 10px 0;">
                  <strong>Prioridad:</strong>
                  <span style="background-color: ${priorityBgColor}; color: ${priorityColor}; padding: 3px 8px; border-radius: 3px; font-weight: bold; font-size: 12px;">
                    ${priorityLabel}
                  </span>
                </p>

                ${description ? `
                <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #eee;">
                  <p style="margin: 5px 0; font-weight: bold; color: #666;">Descripción:</p>
                  <p style="margin: 5px 0; color: #666; font-size: 14px;">${description}</p>
                </div>
                ` : ""}
              </div>

              <p style="margin-top: 30px;">
                <a href="${projectUrl}"
                   style="background-color: #428BCA; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                  Ver Proyecto
                </a>
              </p>

              <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

              <p style="color: #666; font-size: 12px; margin: 0;">
                Este es un recordatorio automático del sistema de gestión de tareas.
              </p>

              <p style="color: #666; font-size: 12px; margin: 10px 0 0 0;">
                © ${new Date().getFullYear()} Nexwork. Todos los derechos reservados.
              </p>
            </div>
          </body>
        </html>
      `,
    }), to)

    return { success: true }
  } catch (error) {
    console.error("Error sending task reminder email:", error)
    return { success: false, error }
  }
}

// ============================================================================
// DAILY TASKS GROUPED EMAIL (MULTIPLE TASKS IN ONE EMAIL)
// ============================================================================

/**
 * Prepares daily reminder email data without sending
 * Used for batch sending to avoid rate limits
 */
export function prepareDailyTasksGroupedEmail({
  to,
  userName,
  dueTomorrowTasks,
  dueTodayTasks,
}: SendDailyTasksGroupedEmailParams): EmailData {
  const hasDueTomorrow = dueTomorrowTasks.length > 0
  const hasDueToday = dueTodayTasks.length > 0

  // Determine email subject and header
  const subject = hasDueToday
    ? `⚠️ Tienes ${dueTodayTasks.length} tarea${dueTodayTasks.length > 1 ? "s" : ""} que vence${dueTodayTasks.length > 1 ? "n" : ""} HOY`
    : `📅 Recordatorio: ${dueTomorrowTasks.length} tarea${dueTomorrowTasks.length > 1 ? "s" : ""} vence${dueTomorrowTasks.length > 1 ? "n" : ""} mañana`

  const tasksUrl = getTasksUrl()
  const dashboardUrl = getDashboardUrl()

    // Generate HTML for due today tasks
    const dueTodayHtml = hasDueToday
      ? dueTodayTasks
          .map(
            (task) => `
        <tr style="border-bottom: 1px solid #eee; background-color: #fff3cd;">
          <td data-label="Tarea" style="padding: 12px 8px; vertical-align: top;">
            <strong style="color: #333;">${task.name}</strong>
            ${task.wbsCode ? `<br><span style="font-size: 12px; color: #999;">${task.wbsCode}</span>` : ""}
          </td>
          <td data-label="Proyecto" style="padding: 12px 8px; vertical-align: top; color: #666;">
            ${task.project.name}
          </td>
          <td data-label="Prioridad" style="padding: 12px 8px; vertical-align: top;">
            <span style="background-color: ${getPriorityBgColor(task.priority)}; color: ${getPriorityColor(task.priority)}; padding: 3px 8px; border-radius: 3px; font-size: 11px; font-weight: bold; white-space: nowrap;">
              ${getPriorityLabel(task.priority)}
            </span>
          </td>
          <td data-label="Estado" style="padding: 12px 8px; vertical-align: top;">
            <span style="color: #666; font-size: 12px;">${getStatusLabel(task.status)}</span>
          </td>
        </tr>
      `
          )
          .join("")
      : ""

    // Generate HTML for due tomorrow tasks
    const dueTomorrowHtml = hasDueTomorrow
      ? dueTomorrowTasks
          .map(
            (task) => `
        <tr style="border-bottom: 1px solid #eee;">
          <td data-label="Tarea" style="padding: 12px 8px; vertical-align: top;">
            <strong style="color: #333;">${task.name}</strong>
            ${task.wbsCode ? `<br><span style="font-size: 12px; color: #999;">${task.wbsCode}</span>` : ""}
          </td>
          <td data-label="Proyecto" style="padding: 12px 8px; vertical-align: top; color: #666;">
            ${task.project.name}
          </td>
          <td data-label="Prioridad" style="padding: 12px 8px; vertical-align: top;">
            <span style="background-color: ${getPriorityBgColor(task.priority)}; color: ${getPriorityColor(task.priority)}; padding: 3px 8px; border-radius: 3px; font-size: 11px; font-weight: bold; white-space: nowrap;">
              ${getPriorityLabel(task.priority)}
            </span>
          </td>
          <td data-label="Estado" style="padding: 12px 8px; vertical-align: top;">
            <span style="color: #666; font-size: 12px;">${getStatusLabel(task.status)}</span>
          </td>
        </tr>
      `
          )
          .join("")
      : ""

    return {
      from: "Nexwork <noreply@tersoft.mx>",
      to,
      subject,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${subject}</title>
            <style>
              @media only screen and (max-width: 600px) {
                table.responsive-table thead { display: none !important; }
                table.responsive-table tr { display: block !important; margin-bottom: 10px !important; border: 1px solid #dee2e6 !important; border-radius: 5px !important; overflow: hidden !important; }
                table.responsive-table td { display: block !important; padding: 8px 10px !important; border-bottom: 1px solid #f0f0f0 !important; text-align: left !important; }
                table.responsive-table td:last-child { border-bottom: 0 !important; }
                table.responsive-table td::before { content: attr(data-label); display: block; font-weight: 700; font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; }
              }
            </style>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 700px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f4f4f4; padding: 20px; border-radius: 10px;">
              <h1 style="color: #428BCA; margin-bottom: 10px;">📅 Recordatorio Diario de Tareas</h1>

              <p>Hola <strong>${userName}</strong>,</p>

              <p>Este es tu recordatorio diario de tareas próximas a vencer:</p>

              ${hasDueToday ? `
              <!-- Due Today Section -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #dc3545;">
                <h2 style="color: #dc3545; margin-top: 0; font-size: 16px; margin-bottom: 10px;">
                  ⚠️ Tareas que Vencen HOY (${dueTodayTasks.length})
                </h2>

                <table class="responsive-table" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                  <thead>
                    <tr style="background-color: #f8f9fa; border-bottom: 2px solid #dee2e6;">
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Tarea</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Proyecto</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Prioridad</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${dueTodayHtml}
                  </tbody>
                </table>
              </div>
              ` : ""}

              ${hasDueTomorrow ? `
              <!-- Due Tomorrow Section -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #ffc107;">
                <h2 style="color: #ffc107; margin-top: 0; font-size: 16px; margin-bottom: 10px;">
                  📅 Tareas que Vencen Mañana (${dueTomorrowTasks.length})
                </h2>

                <table class="responsive-table" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                  <thead>
                    <tr style="background-color: #f8f9fa; border-bottom: 2px solid #dee2e6;">
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Tarea</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Proyecto</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Prioridad</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${dueTomorrowHtml}
                  </tbody>
                </table>
              </div>
              ` : ""}

              <!-- Summary Stats -->
              <div style="background-color: #e7f3ff; border-left: 4px solid #428BCA; padding: 15px; margin: 20px 0;">
                <p style="margin: 0; font-size: 14px;">
                  <strong>Resumen:</strong>
                  ${hasDueToday ? `<br><span style="color: #dc3545;">• Vencen hoy: ${dueTodayTasks.length}</span>` : ""}
                  ${hasDueTomorrow ? `<br><span style="color: #ffc107;">• Vencen mañana: ${dueTomorrowTasks.length}</span>` : ""}
                </p>
              </div>

              <p style="margin-top: 30px; text-align: center;">
                <a href="${tasksUrl}"
                   style="background-color: #428BCA; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold; margin-right: 10px;">
                  Ver Mis Tareas
                </a>
                <a href="${dashboardUrl}"
                   style="background-color: #6c757d; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                  Ir al Dashboard
                </a>
              </p>

              <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

              <p style="color: #666; font-size: 12px; margin: 0;">
                Este es un recordatorio automático del sistema de gestión de tareas.
              </p>

              <p style="color: #666; font-size: 12px; margin: 10px 0 0 0;">
                © ${new Date().getFullYear()} Nexwork. Todos los derechos reservados.
              </p>
            </div>
          </body>
        </html>
      `,
    }
}

/**
 * Sends a daily reminder email with all tasks due tomorrow and today grouped together
 * This prevents email spam by sending one email per user instead of one per task
 * @deprecated Use prepareDailyTasksGroupedEmail + sendEmailBatch instead
 */
export async function sendDailyTasksGroupedEmail({
  to,
  userName,
  dueTomorrowTasks,
  dueTodayTasks,
}: SendDailyTasksGroupedEmailParams): Promise<{ success: boolean; error?: unknown }> {
  try {
    const emailData = prepareDailyTasksGroupedEmail({
      to,
      userName,
      dueTomorrowTasks,
      dueTodayTasks,
    })

    await sendWithRateLimitAndRetry(() => resend.emails.send(emailData), to)
    return { success: true }
  } catch (error) {
    console.error("Error sending daily tasks grouped email:", error)
    return { success: false, error }
  }
}

// ============================================================================
// WEEKLY SUMMARY EMAIL
// ============================================================================

/**
 * Sends a weekly summary email to a user with their delayed and upcoming tasks
 */
export async function sendWeeklySummaryEmail({
  to,
  userName,
  delayedTasks,
  dueThisWeekTasks,
  weekDateRange,
}: SendWeeklySummaryEmailParams): Promise<{ success: boolean; error?: unknown }> {
  try {
    const subject = `📊 Resumen Semanal de Tareas - ${weekDateRange}`
    const dashboardUrl = getDashboardUrl()
    const tasksUrl = getTasksUrl()

    const hasDelayedTasks = delayedTasks.length > 0
    const hasDueThisWeekTasks = dueThisWeekTasks.length > 0

    // Generate delayed tasks HTML
    const delayedTasksHtml = hasDelayedTasks
      ? delayedTasks
          .map(
            (task) => `
        <tr style="border-bottom: 1px solid #eee;">
          <td data-label="Tarea" style="padding: 12px 8px; vertical-align: top;">
            <strong style="color: #333;">${task.name}</strong>
            ${task.wbsCode ? `<br><span style="font-size: 12px; color: #999;">${task.wbsCode}</span>` : ""}
          </td>
          <td data-label="Proyecto" style="padding: 12px 8px; vertical-align: top; color: #666;">
            ${task.project.name}
          </td>
          <td data-label="Prioridad" style="padding: 12px 8px; vertical-align: top;">
            <span style="background-color: ${getPriorityBgColor(task.priority)}; color: ${getPriorityColor(task.priority)}; padding: 3px 8px; border-radius: 3px; font-size: 11px; font-weight: bold; white-space: nowrap;">
              ${getPriorityLabel(task.priority)}
            </span>
          </td>
          <td data-label="Estado" style="padding: 12px 8px; vertical-align: top; color: #dc3545; font-weight: bold; font-size: 13px;">
            ${task.endDate ? getOverdueMessage(task.endDate) : "Sin fecha"}
          </td>
        </tr>
      `
          )
          .join("")
      : `
        <tr>
          <td colspan="4" style="padding: 20px; text-align: center; color: #28a745; font-weight: bold;">
            ✅ ¡Excelente! No tienes tareas retrasadas
          </td>
        </tr>
      `

    // Generate due this week tasks HTML
    const dueThisWeekTasksHtml = hasDueThisWeekTasks
      ? dueThisWeekTasks
          .map(
            (task) => `
        <tr style="border-bottom: 1px solid #eee;">
          <td data-label="Tarea" style="padding: 12px 8px; vertical-align: top;">
            <strong style="color: #333;">${task.name}</strong>
            ${task.wbsCode ? `<br><span style="font-size: 12px; color: #999;">${task.wbsCode}</span>` : ""}
          </td>
          <td data-label="Proyecto" style="padding: 12px 8px; vertical-align: top; color: #666;">
            ${task.project.name}
          </td>
          <td data-label="Prioridad" style="padding: 12px 8px; vertical-align: top;">
            <span style="background-color: ${getPriorityBgColor(task.priority)}; color: ${getPriorityColor(task.priority)}; padding: 3px 8px; border-radius: 3px; font-size: 11px; font-weight: bold; white-space: nowrap;">
              ${getPriorityLabel(task.priority)}
            </span>
          </td>
          <td data-label="Vencimiento" style="padding: 12px 8px; vertical-align: top; color: #666; font-size: 13px;">
            ${task.endDate ? formatDateShortSpanish(task.endDate) : "Sin fecha"}
          </td>
        </tr>
      `
          )
          .join("")
      : `
        <tr>
          <td colspan="4" style="padding: 20px; text-align: center; color: #6c757d; font-style: italic;">
            No tienes tareas programadas para esta semana
          </td>
        </tr>
      `

    await sendWithRateLimitAndRetry(() => resend.emails.send({
      from: "Nexwork <noreply@tersoft.mx>",
      to,
      subject,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${subject}</title>
            <style>
              @media only screen and (max-width: 600px) {
                table.responsive-table thead { display: none !important; }
                table.responsive-table tr { display: block !important; margin-bottom: 10px !important; border: 1px solid #dee2e6 !important; border-radius: 5px !important; overflow: hidden !important; }
                table.responsive-table td { display: block !important; padding: 8px 10px !important; border-bottom: 1px solid #f0f0f0 !important; text-align: left !important; }
                table.responsive-table td:last-child { border-bottom: 0 !important; }
                table.responsive-table td::before { content: attr(data-label); display: block; font-weight: 700; font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; }
              }
            </style>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 700px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f4f4f4; padding: 20px; border-radius: 10px;">
              <h1 style="color: #428BCA; margin-bottom: 10px;">📊 Resumen Semanal</h1>
              <p style="color: #666; margin-top: 0; font-size: 14px;">${weekDateRange}</p>

              <p>Hola <strong>${userName}</strong>,</p>

              <p>Aquí está tu resumen semanal de tareas:</p>

              <!-- Delayed Tasks Section -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h2 style="color: #dc3545; margin-top: 0; font-size: 16px; border-bottom: 2px solid #dc3545; padding-bottom: 10px;">
                  ⚠️ Tareas Retrasadas (${delayedTasks.length})
                </h2>

                <table class="responsive-table" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                  <thead>
                    <tr style="background-color: #f8f9fa; border-bottom: 2px solid #dee2e6;">
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Tarea</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Proyecto</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Prioridad</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${delayedTasksHtml}
                  </tbody>
                </table>
              </div>

              <!-- Due This Week Section -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h2 style="color: #ffc107; margin-top: 0; font-size: 16px; border-bottom: 2px solid #ffc107; padding-bottom: 10px;">
                  📅 Tareas que Vencen Esta Semana (${dueThisWeekTasks.length})
                </h2>

                <table class="responsive-table" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                  <thead>
                    <tr style="background-color: #f8f9fa; border-bottom: 2px solid #dee2e6;">
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Tarea</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Proyecto</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Prioridad</th>
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Vencimiento</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${dueThisWeekTasksHtml}
                  </tbody>
                </table>
              </div>

              <!-- Summary Stats -->
              <div style="background-color: #e7f3ff; border-left: 4px solid #428BCA; padding: 15px; margin: 20px 0;">
                <p style="margin: 0; font-size: 14px;">
                  <strong>Total de tareas activas:</strong> ${delayedTasks.length + dueThisWeekTasks.length}
                  <br>
                  <span style="color: #dc3545;">• Retrasadas: ${delayedTasks.length}</span>
                  <br>
                  <span style="color: #ffc107;">• Próximas a vencer: ${dueThisWeekTasks.length}</span>
                </p>
              </div>

              <p style="margin-top: 30px; text-align: center;">
                <a href="${tasksUrl}"
                   style="background-color: #428BCA; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold; margin-right: 10px;">
                  Ver Mis Tareas
                </a>
                <a href="${dashboardUrl}"
                   style="background-color: #6c757d; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                  Ir al Dashboard
                </a>
              </p>

              <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

              <p style="color: #666; font-size: 12px; margin: 0;">
                Este es un resumen automático que se envía cada lunes.
              </p>

              <p style="color: #666; font-size: 12px; margin: 10px 0 0 0;">
                © ${new Date().getFullYear()} Nexwork. Todos los derechos reservados.
              </p>
            </div>
          </body>
        </html>
      `,
    }), to)

    return { success: true }
  } catch (error) {
    console.error("Error sending weekly summary email:", error)
    return { success: false, error }
  }
}

// ============================================================================
// EXECUTIVE SUMMARY EMAIL
// ============================================================================

/**
 * Sends an executive summary email to leadership with high-level project statistics
 */
export async function sendExecutiveSummaryEmail({
  to,
  userName,
  weekDateRange,
  stats,
  projectsWithOverdue,
  teamWorkload,
}: SendExecutiveSummaryEmailParams): Promise<{ success: boolean; error?: unknown }> {
  try {
    const subject = `📈 Resumen Ejecutivo Semanal - ${weekDateRange}`
    const dashboardUrl = getDashboardUrl()

    // Generate projects with overdue tasks table
    const projectsHtml = projectsWithOverdue.length > 0
      ? projectsWithOverdue
          .slice(0, 10) // Top 10 projects with most overdue tasks
          .map(
            (project) => `
        <tr style="border-bottom: 1px solid #eee;">
          <td data-label="Proyecto / Cliente" style="padding: 12px 8px; vertical-align: top;">
            <strong style="color: #333;">${project.projectName}</strong>
            <br><span style="font-size: 12px; color: #999;">${project.clientName}</span>
          </td>
          <td data-label="Total" style="padding: 12px 8px; vertical-align: top; text-align: center; color: #666;">
            ${project.totalTasks}
          </td>
          <td data-label="Completadas" style="padding: 12px 8px; vertical-align: top; text-align: center; color: #28a745; font-weight: bold;">
            ${project.completedTasks}
          </td>
          <td data-label="Retrasadas" style="padding: 12px 8px; vertical-align: top; text-align: center; color: #dc3545; font-weight: bold;">
            ${project.overdueTasks}
          </td>
          <td data-label="% Avance" style="padding: 12px 8px; vertical-align: top; text-align: center;">
            <span style="color: ${project.completionPercentage >= 75 ? "#28a745" : project.completionPercentage >= 50 ? "#ffc107" : "#dc3545"}; font-weight: bold;">
              ${project.completionPercentage}%
            </span>
          </td>
        </tr>
      `
          )
          .join("")
      : `
        <tr>
          <td colspan="5" style="padding: 20px; text-align: center; color: #28a745; font-weight: bold;">
            ✅ ¡Excelente! No hay proyectos con tareas retrasadas
          </td>
        </tr>
      `

    // Generate team workload table
    const teamWorkloadHtml = teamWorkload.length > 0
      ? teamWorkload
          .slice(0, 10) // Top 10 users with most tasks
          .map(
            (member, index) => `
        <tr style="border-bottom: 1px solid #eee; ${index < 3 ? "background-color: #fff3cd;" : ""}">
          <td data-label="Usuario" style="padding: 12px 8px; vertical-align: top;">
            <strong style="color: #333;">${member.userName}</strong>
            <br><span style="font-size: 12px; color: #999;">${member.email}</span>
          </td>
          <td data-label="Tareas Activas" style="padding: 12px 8px; vertical-align: top; text-align: center; color: #666; font-weight: bold; font-size: 16px;">
            ${member.totalTasks}
          </td>
          <td data-label="Urgentes" style="padding: 12px 8px; vertical-align: top; text-align: center; color: #dc3545; font-weight: bold;">
            ${member.urgentTasks}
          </td>
          <td data-label="Alta Prioridad" style="padding: 12px 8px; vertical-align: top; text-align: center; color: #ffc107; font-weight: bold;">
            ${member.highPriorityTasks}
          </td>
        </tr>
      `
          )
          .join("")
      : `
        <tr>
          <td colspan="4" style="padding: 20px; text-align: center; color: #6c757d; font-style: italic;">
            No hay tareas activas asignadas al equipo
          </td>
        </tr>
      `

    await sendWithRateLimitAndRetry(() => resend.emails.send({
      from: "Nexwork <noreply@tersoft.mx>",
      to,
      subject,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${subject}</title>
            <style>
              @media only screen and (max-width: 600px) {
                table.responsive-table thead { display: none !important; }
                table.responsive-table tr { display: block !important; margin-bottom: 10px !important; border: 1px solid #dee2e6 !important; border-radius: 5px !important; overflow: hidden !important; }
                table.responsive-table td { display: block !important; padding: 8px 10px !important; border-bottom: 1px solid #f0f0f0 !important; text-align: left !important; }
                table.responsive-table td:last-child { border-bottom: 0 !important; }
                table.responsive-table td::before { content: attr(data-label); display: block; font-weight: 700; font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; }
                .stats-grid td { display: block !important; width: 100% !important; box-sizing: border-box !important; margin-bottom: 8px !important; }
              }
            </style>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f4f4f4; padding: 20px; border-radius: 10px;">
              <h1 style="color: #428BCA; margin-bottom: 10px;">📈 Resumen Ejecutivo</h1>
              <p style="color: #666; margin-top: 0; font-size: 14px;">${weekDateRange}</p>

              <p>Hola <strong>${userName}</strong>,</p>

              <p>Aquí está el resumen ejecutivo semanal del estado de los proyectos:</p>

              <!-- Overall Stats -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #428BCA;">
                <h2 style="color: #428BCA; margin-top: 0; font-size: 16px; margin-bottom: 15px;">📊 Estadísticas Generales</h2>

                <table class="stats-grid" style="width: 100%; border-collapse: separate; border-spacing: 8px;">
                  <tr>
                    <td style="text-align: center; padding: 10px; background-color: #f8f9fa; border-radius: 5px; width: 20%;">
                      <div style="font-size: 28px; font-weight: bold; color: #428BCA;">${stats.totalProjects}</div>
                      <div style="font-size: 12px; color: #666; margin-top: 5px;">Proyectos Totales</div>
                    </td>
                    <td style="text-align: center; padding: 10px; background-color: #f8f9fa; border-radius: 5px; width: 20%;">
                      <div style="font-size: 28px; font-weight: bold; color: #28a745;">${stats.activeProjects}</div>
                      <div style="font-size: 12px; color: #666; margin-top: 5px;">Proyectos Activos</div>
                    </td>
                    <td style="text-align: center; padding: 10px; background-color: #f8f9fa; border-radius: 5px; width: 20%;">
                      <div style="font-size: 28px; font-weight: bold; color: #666;">${stats.totalTasks}</div>
                      <div style="font-size: 12px; color: #666; margin-top: 5px;">Tareas Totales</div>
                    </td>
                    <td style="text-align: center; padding: 10px; background-color: #f8f9fa; border-radius: 5px; width: 20%;">
                      <div style="font-size: 28px; font-weight: bold; color: ${stats.overdueTasks > 0 ? "#dc3545" : "#28a745"};">${stats.overdueTasks}</div>
                      <div style="font-size: 12px; color: #666; margin-top: 5px;">Tareas Retrasadas</div>
                    </td>
                    <td style="text-align: center; padding: 10px; background-color: #e7f3ff; border-radius: 5px; border: 2px solid #428BCA; width: 20%;">
                      <div style="font-size: 28px; font-weight: bold; color: ${stats.completionPercentage >= 75 ? "#28a745" : stats.completionPercentage >= 50 ? "#ffc107" : "#dc3545"};">${stats.completionPercentage}%</div>
                      <div style="font-size: 12px; color: #666; margin-top: 5px;">Completado</div>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- Projects with Overdue Tasks -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h2 style="color: #dc3545; margin-top: 0; font-size: 16px; border-bottom: 2px solid #dc3545; padding-bottom: 10px;">
                  ⚠️ Proyectos con Tareas Retrasadas (${projectsWithOverdue.length})
                </h2>

                <table class="responsive-table" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                  <thead>
                    <tr style="background-color: #f8f9fa; border-bottom: 2px solid #dee2e6;">
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Proyecto / Cliente</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">Total</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">Completadas</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">Retrasadas</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">% Avance</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${projectsHtml}
                  </tbody>
                </table>
              </div>

              <!-- Team Workload -->
              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h2 style="color: #428BCA; margin-top: 0; font-size: 16px; border-bottom: 2px solid #428BCA; padding-bottom: 10px;">
                  👥 Carga de Trabajo del Equipo (Top ${Math.min(10, teamWorkload.length)})
                </h2>

                ${teamWorkload.length > 0 ? `<p style="font-size: 12px; color: #666; margin: 10px 0;"><em>Los 3 primeros tienen la mayor carga de trabajo</em></p>` : ""}

                <table class="responsive-table" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                  <thead>
                    <tr style="background-color: #f8f9fa; border-bottom: 2px solid #dee2e6;">
                      <th style="padding: 10px 8px; text-align: left; font-size: 12px; color: #666; font-weight: 600;">Usuario</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">Tareas Activas</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">Urgentes</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 12px; color: #666; font-weight: 600;">Alta Prioridad</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${teamWorkloadHtml}
                  </tbody>
                </table>
              </div>

              <p style="margin-top: 30px; text-align: center;">
                <a href="${dashboardUrl}"
                   style="background-color: #428BCA; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                  Ver Dashboard Completo
                </a>
              </p>

              <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

              <p style="color: #666; font-size: 12px; margin: 0;">
                Este es un resumen ejecutivo automático que se envía cada lunes.
              </p>

              <p style="color: #666; font-size: 12px; margin: 10px 0 0 0;">
                © ${new Date().getFullYear()} Nexwork. Todos los derechos reservados.
              </p>
            </div>
          </body>
        </html>
      `,
    }), to)

    return { success: true }
  } catch (error) {
    console.error("Error sending executive summary email:", error)
    return { success: false, error }
  }
}
