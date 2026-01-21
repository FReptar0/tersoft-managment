import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  getDueTomorrowTasks,
  getDueTodayTasks,
  groupTasksByAssignee,
} from "@/lib/cron-utils"
import { sendTaskReminderEmail } from "@/lib/email-notifications"

/**
 * Daily Task Reminders Cron Job
 *
 * Purpose: Send reminder emails for tasks due tomorrow and tasks due today
 * Schedule: Daily at 9:00 AM Mexico time (0 9 * * *)
 * Endpoint: GET /api/cron/daily-task-reminders
 *
 * This cron job:
 * 1. Queries tasks due tomorrow (day-before reminder)
 * 2. Queries tasks due today (due-date reminder)
 * 3. Sends individual email reminders to assignees
 * 4. Excludes CLIENT role users from notifications
 * 5. Logs results for monitoring
 *
 * Security: Requires CRON_SECRET in Authorization header
 */

interface CronLogResult {
  cronType: string
  timestamp: string
  dueTomorrowCount: number
  dueTodayCount: number
  emailsSent: number
  emailsFailed: number
  tasksProcessed: number
  errors: Array<{ email: string; error: string }>
}

export async function GET(request: NextRequest) {
  try {
    // ========================================================================
    // SECURITY: Verify CRON_SECRET
    // ========================================================================
    const authHeader = request.headers.get("authorization")
    const token = authHeader?.replace("Bearer ", "")

    if (token !== process.env.CRON_SECRET) {
      console.error(
        JSON.stringify({
          level: "error",
          cronType: "daily-task-reminders",
          timestamp: new Date().toISOString(),
          message: "Unauthorized cron access attempt",
          ip: request.headers.get("x-forwarded-for") || "unknown",
        })
      )

      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // ========================================================================
    // INITIALIZE LOGGING
    // ========================================================================
    const logResult: CronLogResult = {
      cronType: "daily-task-reminders",
      timestamp: new Date().toISOString(),
      dueTomorrowCount: 0,
      dueTodayCount: 0,
      emailsSent: 0,
      emailsFailed: 0,
      tasksProcessed: 0,
      errors: [],
    }

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "daily-task-reminders",
        timestamp: logResult.timestamp,
        message: "Starting daily task reminders cron",
      })
    )

    // ========================================================================
    // QUERY TASKS DUE TOMORROW AND TODAY
    // ========================================================================
    const [dueTomorrowTasks, dueTodayTasks] = await Promise.all([
      getDueTomorrowTasks(prisma),
      getDueTodayTasks(prisma),
    ])

    logResult.dueTomorrowCount = dueTomorrowTasks.length
    logResult.dueTodayCount = dueTodayTasks.length
    logResult.tasksProcessed = dueTomorrowTasks.length + dueTodayTasks.length

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "daily-task-reminders",
        timestamp: new Date().toISOString(),
        message: "Tasks queried successfully",
        dueTomorrowCount: logResult.dueTomorrowCount,
        dueTodayCount: logResult.dueTodayCount,
      })
    )

    // ========================================================================
    // SEND REMINDERS FOR TASKS DUE TOMORROW
    // ========================================================================
    for (const task of dueTomorrowTasks) {
      // Skip if no assignee (shouldn't happen due to query filter, but safeguard)
      if (!task.assignee) {
        console.warn(
          JSON.stringify({
            level: "warn",
            cronType: "daily-task-reminders",
            timestamp: new Date().toISOString(),
            message: "Task has no assignee, skipping",
            taskId: task.id,
            taskName: task.name,
          })
        )
        continue
      }

      try {
        const result = await sendTaskReminderEmail({
          to: task.assignee.email,
          taskName: task.name,
          assigneeName: task.assignee.name,
          projectName: task.project.name,
          projectId: task.project.id,
          endDate: task.endDate!,
          status: task.status,
          priority: task.priority,
          wbsCode: task.wbsCode,
          description: task.description,
          isDueToday: false, // This is a "day before" reminder
        })

        if (result.success) {
          logResult.emailsSent++
          console.log(
            JSON.stringify({
              level: "info",
              cronType: "daily-task-reminders",
              timestamp: new Date().toISOString(),
              message: "Day-before reminder sent successfully",
              taskId: task.id,
              taskName: task.name,
              email: task.assignee.email,
            })
          )
        } else {
          logResult.emailsFailed++
          logResult.errors.push({
            email: task.assignee.email,
            error: result.error
              ? JSON.stringify(result.error)
              : "Unknown error",
          })
          console.error(
            JSON.stringify({
              level: "error",
              cronType: "daily-task-reminders",
              timestamp: new Date().toISOString(),
              message: "Failed to send day-before reminder",
              taskId: task.id,
              taskName: task.name,
              email: task.assignee.email,
              error: result.error,
            })
          )
        }
      } catch (error) {
        logResult.emailsFailed++
        logResult.errors.push({
          email: task.assignee.email,
          error: error instanceof Error ? error.message : "Unknown error",
        })
        console.error(
          JSON.stringify({
            level: "error",
            cronType: "daily-task-reminders",
            timestamp: new Date().toISOString(),
            message: "Exception while sending day-before reminder",
            taskId: task.id,
            taskName: task.name,
            email: task.assignee.email,
            error: error instanceof Error ? error.message : "Unknown error",
            stack: error instanceof Error ? error.stack : undefined,
          })
        )
      }

      // Small delay between emails to avoid rate limiting (10ms)
      await new Promise((resolve) => setTimeout(resolve, 10))
    }

    // ========================================================================
    // SEND REMINDERS FOR TASKS DUE TODAY
    // ========================================================================
    for (const task of dueTodayTasks) {
      // Skip if no assignee (shouldn't happen due to query filter, but safeguard)
      if (!task.assignee) {
        console.warn(
          JSON.stringify({
            level: "warn",
            cronType: "daily-task-reminders",
            timestamp: new Date().toISOString(),
            message: "Task has no assignee, skipping",
            taskId: task.id,
            taskName: task.name,
          })
        )
        continue
      }

      try {
        const result = await sendTaskReminderEmail({
          to: task.assignee.email,
          taskName: task.name,
          assigneeName: task.assignee.name,
          projectName: task.project.name,
          projectId: task.project.id,
          endDate: task.endDate!,
          status: task.status,
          priority: task.priority,
          wbsCode: task.wbsCode,
          description: task.description,
          isDueToday: true, // This is a "due today" reminder
        })

        if (result.success) {
          logResult.emailsSent++
          console.log(
            JSON.stringify({
              level: "info",
              cronType: "daily-task-reminders",
              timestamp: new Date().toISOString(),
              message: "Due-today reminder sent successfully",
              taskId: task.id,
              taskName: task.name,
              email: task.assignee.email,
            })
          )
        } else {
          logResult.emailsFailed++
          logResult.errors.push({
            email: task.assignee.email,
            error: result.error
              ? JSON.stringify(result.error)
              : "Unknown error",
          })
          console.error(
            JSON.stringify({
              level: "error",
              cronType: "daily-task-reminders",
              timestamp: new Date().toISOString(),
              message: "Failed to send due-today reminder",
              taskId: task.id,
              taskName: task.name,
              email: task.assignee.email,
              error: result.error,
            })
          )
        }
      } catch (error) {
        logResult.emailsFailed++
        logResult.errors.push({
          email: task.assignee.email,
          error: error instanceof Error ? error.message : "Unknown error",
        })
        console.error(
          JSON.stringify({
            level: "error",
            cronType: "daily-task-reminders",
            timestamp: new Date().toISOString(),
            message: "Exception while sending due-today reminder",
            taskId: task.id,
            taskName: task.name,
            email: task.assignee.email,
            error: error instanceof Error ? error.message : "Unknown error",
            stack: error instanceof Error ? error.stack : undefined,
          })
        )
      }

      // Small delay between emails to avoid rate limiting (10ms)
      await new Promise((resolve) => setTimeout(resolve, 10))
    }

    // ========================================================================
    // LOG FINAL RESULTS
    // ========================================================================
    console.log(
      JSON.stringify({
        level: "info",
        cronType: "daily-task-reminders",
        timestamp: new Date().toISOString(),
        message: "Daily task reminders cron completed",
        summary: {
          dueTomorrowCount: logResult.dueTomorrowCount,
          dueTodayCount: logResult.dueTodayCount,
          tasksProcessed: logResult.tasksProcessed,
          emailsSent: logResult.emailsSent,
          emailsFailed: logResult.emailsFailed,
          errorCount: logResult.errors.length,
        },
      })
    )

    // ========================================================================
    // RETURN SUCCESS
    // ========================================================================
    return NextResponse.json({
      success: true,
      dueTomorrowCount: logResult.dueTomorrowCount,
      dueTodayCount: logResult.dueTodayCount,
      tasksProcessed: logResult.tasksProcessed,
      emailsSent: logResult.emailsSent,
      emailsFailed: logResult.emailsFailed,
      errors: logResult.errors,
    })
  } catch (error) {
    // ========================================================================
    // TOP-LEVEL ERROR HANDLING
    // ========================================================================
    console.error(
      JSON.stringify({
        level: "error",
        cronType: "daily-task-reminders",
        timestamp: new Date().toISOString(),
        message: "Fatal error in daily task reminders cron",
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      })
    )

    // Return 200 to prevent Vercel from retrying
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal error occurred",
      },
      { status: 200 }
    )
  }
}
