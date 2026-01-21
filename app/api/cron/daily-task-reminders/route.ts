import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  getDueTomorrowTasks,
  getDueTodayTasks,
  groupTasksByAssignee,
} from "@/lib/cron-utils"
import {
  prepareDailyTasksGroupedEmail,
  sendEmailBatch,
  type EmailData,
} from "@/lib/email-notifications"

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
 * 3. Groups tasks by assignee to send ONE email per user (not one per task)
 * 4. Sends consolidated email with all user's tasks
 * 5. Excludes CLIENT role users from notifications
 * 6. Logs results for monitoring
 *
 * Security: Requires CRON_SECRET in Authorization header
 */

interface CronLogResult {
  cronType: string
  timestamp: string
  dueTomorrowCount: number
  dueTodayCount: number
  usersNotified: number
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
      usersNotified: 0,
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
    // GROUP TASKS BY ASSIGNEE
    // ========================================================================
    // Combine both task lists and group by user
    const allTasks = [...dueTomorrowTasks, ...dueTodayTasks]
    const tasksByUser = groupTasksByAssignee(allTasks)

    logResult.usersNotified = tasksByUser.size

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "daily-task-reminders",
        timestamp: new Date().toISOString(),
        message: "Tasks grouped by assignee",
        usersNotified: logResult.usersNotified,
      })
    )

    // ========================================================================
    // PREPARE ALL EMAILS (without sending yet)
    // ========================================================================
    const emailsToSend: EmailData[] = []

    for (const [userId, userTasks] of tasksByUser) {
      const user = userTasks[0].assignee

      if (!user) {
        console.warn(
          JSON.stringify({
            level: "warn",
            cronType: "daily-task-reminders",
            timestamp: new Date().toISOString(),
            message: "User not found for tasks, skipping",
            userId,
          })
        )
        continue
      }

      // Separate this user's tasks into tomorrow vs today
      const userDueTomorrow = userTasks.filter((task) =>
        dueTomorrowTasks.some((t) => t.id === task.id)
      )
      const userDueToday = userTasks.filter((task) =>
        dueTodayTasks.some((t) => t.id === task.id)
      )

      // Skip if user has no tasks (shouldn't happen, but safeguard)
      if (userDueTomorrow.length === 0 && userDueToday.length === 0) {
        console.warn(
          JSON.stringify({
            level: "warn",
            cronType: "daily-task-reminders",
            timestamp: new Date().toISOString(),
            message: "User has no tasks after filtering, skipping",
            userId,
            userName: user.name,
          })
        )
        continue
      }

      // Prepare email data (don't send yet)
      const emailData = prepareDailyTasksGroupedEmail({
        to: user.email,
        userName: user.name,
        dueTomorrowTasks: userDueTomorrow,
        dueTodayTasks: userDueToday,
      })

      emailsToSend.push(emailData)

      console.log(
        JSON.stringify({
          level: "info",
          cronType: "daily-task-reminders",
          timestamp: new Date().toISOString(),
          message: "Email prepared for user",
          userId,
          userName: user.name,
          email: user.email,
          dueTomorrowCount: userDueTomorrow.length,
          dueTodayCount: userDueToday.length,
        })
      )
    }

    // ========================================================================
    // SEND ALL EMAILS IN BATCHES (avoid rate limits)
    // ========================================================================
    console.log(
      JSON.stringify({
        level: "info",
        cronType: "daily-task-reminders",
        timestamp: new Date().toISOString(),
        message: "Sending emails in batches",
        totalEmails: emailsToSend.length,
      })
    )

    const batchResult = await sendEmailBatch(emailsToSend)

    logResult.emailsSent = batchResult.sent
    logResult.emailsFailed = batchResult.failed

    if (batchResult.errors.length > 0) {
      logResult.errors = batchResult.errors.map((err) => ({
        email: `Batch ${err.batchIndex}`,
        error: err.error,
      }))
    }

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "daily-task-reminders",
        timestamp: new Date().toISOString(),
        message: "Batch sending completed",
        emailsSent: batchResult.sent,
        emailsFailed: batchResult.failed,
        errors: batchResult.errors.length,
      })
    )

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
          usersNotified: logResult.usersNotified,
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
      usersNotified: logResult.usersNotified,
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
