import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  getDelayedTasks,
  getDueThisWeekTasks,
  groupTasksByAssignee,
  getWeekDateRange,
  getStartOfDay,
} from "@/lib/cron-utils"
import { sendWeeklySummaryEmail } from "@/lib/email-notifications"

/**
 * Weekly Summary Cron Job
 *
 * Purpose: Send weekly summary emails to users with delayed and upcoming tasks
 * Schedule: Every Monday at 9:00 AM Mexico time (0 9 * * 1)
 * Endpoint: GET /api/cron/weekly-summary
 *
 * This cron job:
 * 1. Queries all delayed (overdue) tasks
 * 2. Queries tasks due in the next 7 days
 * 3. Groups tasks by assignee
 * 4. Sends one consolidated email per user
 * 5. Only sends to users who have assigned tasks
 * 6. Excludes CLIENT role users from notifications
 * 7. Logs results for monitoring
 *
 * Security: Requires CRON_SECRET in Authorization header
 */

interface CronLogResult {
  cronType: string
  timestamp: string
  delayedTasksCount: number
  dueThisWeekCount: number
  usersWithTasks: number
  emailsSent: number
  emailsFailed: number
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
          cronType: "weekly-summary",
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
      cronType: "weekly-summary",
      timestamp: new Date().toISOString(),
      delayedTasksCount: 0,
      dueThisWeekCount: 0,
      usersWithTasks: 0,
      emailsSent: 0,
      emailsFailed: 0,
      errors: [],
    }

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "weekly-summary",
        timestamp: logResult.timestamp,
        message: "Starting weekly summary cron",
      })
    )

    // ========================================================================
    // QUERY DELAYED AND UPCOMING TASKS
    // ========================================================================
    const [delayedTasks, dueThisWeekTasks] = await Promise.all([
      getDelayedTasks(prisma),
      getDueThisWeekTasks(prisma),
    ])

    logResult.delayedTasksCount = delayedTasks.length
    logResult.dueThisWeekCount = dueThisWeekTasks.length

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "weekly-summary",
        timestamp: new Date().toISOString(),
        message: "Tasks queried successfully",
        delayedTasksCount: logResult.delayedTasksCount,
        dueThisWeekCount: logResult.dueThisWeekCount,
      })
    )

    // ========================================================================
    // COMBINE AND GROUP TASKS BY ASSIGNEE
    // ========================================================================
    // Combine all tasks and group by assignee to send one email per user
    const allTasks = [...delayedTasks, ...dueThisWeekTasks]
    const tasksByUser = groupTasksByAssignee(allTasks)

    logResult.usersWithTasks = tasksByUser.size

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "weekly-summary",
        timestamp: new Date().toISOString(),
        message: "Tasks grouped by assignee",
        usersWithTasks: logResult.usersWithTasks,
      })
    )

    // ========================================================================
    // SEND WEEKLY SUMMARY TO EACH USER
    // ========================================================================
    const weekDateRange = getWeekDateRange()
    const todayStart = getStartOfDay(new Date())

    for (const [userId, userTasks] of tasksByUser) {
      const user = userTasks[0].assignee

      // Separate delayed vs due this week for this user
      const userDelayed = userTasks.filter(
        (t) => t.endDate && new Date(t.endDate) < todayStart
      )
      const userDueThisWeek = userTasks.filter(
        (t) => t.endDate && new Date(t.endDate) >= todayStart
      )

      // Skip if user has no tasks (shouldn't happen, but safeguard)
      if (userDelayed.length === 0 && userDueThisWeek.length === 0) {
        console.warn(
          JSON.stringify({
            level: "warn",
            cronType: "weekly-summary",
            timestamp: new Date().toISOString(),
            message: "User has no tasks after filtering, skipping",
            userId,
            userName: user?.name,
          })
        )
        continue
      }

      if (!user) {
        console.warn(
          JSON.stringify({
            level: "warn",
            cronType: "weekly-summary",
            timestamp: new Date().toISOString(),
            message: "User not found for tasks, skipping",
            userId,
          })
        )
        continue
      }

      try {
        const result = await sendWeeklySummaryEmail({
          to: user.email,
          userName: user.name,
          delayedTasks: userDelayed,
          dueThisWeekTasks: userDueThisWeek,
          weekDateRange,
        })

        if (result.success) {
          logResult.emailsSent++
          console.log(
            JSON.stringify({
              level: "info",
              cronType: "weekly-summary",
              timestamp: new Date().toISOString(),
              message: "Weekly summary sent successfully",
              userId,
              userName: user.name,
              email: user.email,
              delayedCount: userDelayed.length,
              dueThisWeekCount: userDueThisWeek.length,
            })
          )
        } else {
          logResult.emailsFailed++
          logResult.errors.push({
            email: user.email,
            error: result.error
              ? JSON.stringify(result.error)
              : "Unknown error",
          })
          console.error(
            JSON.stringify({
              level: "error",
              cronType: "weekly-summary",
              timestamp: new Date().toISOString(),
              message: "Failed to send weekly summary",
              userId,
              userName: user.name,
              email: user.email,
              error: result.error,
            })
          )
        }
      } catch (error) {
        logResult.emailsFailed++
        logResult.errors.push({
          email: user.email,
          error: error instanceof Error ? error.message : "Unknown error",
        })
        console.error(
          JSON.stringify({
            level: "error",
            cronType: "weekly-summary",
            timestamp: new Date().toISOString(),
            message: "Exception while sending weekly summary",
            userId,
            userName: user.name,
            email: user.email,
            error: error instanceof Error ? error.message : "Unknown error",
            stack: error instanceof Error ? error.stack : undefined,
          })
        )
      }

      // Note: Rate limiting is handled by sendWeeklySummaryEmail via email-rate-limiter
      // No additional delay needed here
    }

    // ========================================================================
    // LOG FINAL RESULTS
    // ========================================================================
    console.log(
      JSON.stringify({
        level: "info",
        cronType: "weekly-summary",
        timestamp: new Date().toISOString(),
        message: "Weekly summary cron completed",
        summary: {
          delayedTasksCount: logResult.delayedTasksCount,
          dueThisWeekCount: logResult.dueThisWeekCount,
          usersWithTasks: logResult.usersWithTasks,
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
      delayedTasksCount: logResult.delayedTasksCount,
      dueThisWeekCount: logResult.dueThisWeekCount,
      usersWithTasks: logResult.usersWithTasks,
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
        cronType: "weekly-summary",
        timestamp: new Date().toISOString(),
        message: "Fatal error in weekly summary cron",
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
