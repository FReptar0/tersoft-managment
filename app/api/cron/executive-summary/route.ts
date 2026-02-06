import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { TaskStatus, TaskPriority } from "@prisma/client"
import { EXECUTIVE_MIN_LEVEL, getWeekDateRange, getStartOfDay } from "@/lib/cron-utils"
import {
  sendExecutiveSummaryEmail,
  ExecutiveStats,
  ProjectWithOverdue,
  TeamWorkload,
} from "@/lib/email-notifications"

/**
 * Executive Summary Cron Job
 *
 * Purpose: Send weekly executive summaries to leadership with high-level statistics
 * Schedule: Every Monday at 9:00 AM Mexico time (0 9 * * 1)
 * Endpoint: GET /api/cron/executive-summary
 *
 * This cron job:
 * 1. Queries all projects and their tasks
 * 2. Calculates overall statistics (completion %, overdue count, etc.)
 * 3. Identifies projects with overdue tasks
 * 4. Calculates team workload distribution
 * 5. Sends executive summary to SUPERADMIN, ADMIN, and SUPERVISOR roles
 * 6. Logs results for monitoring
 *
 * Recipients: Only SUPERADMIN, ADMIN, SUPERVISOR roles
 *
 * Security: Requires CRON_SECRET in Authorization header
 */

interface CronLogResult {
  cronType: string
  timestamp: string
  executivesCount: number
  projectsAnalyzed: number
  projectsWithOverdue: number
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
          cronType: "executive-summary",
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
      cronType: "executive-summary",
      timestamp: new Date().toISOString(),
      executivesCount: 0,
      projectsAnalyzed: 0,
      projectsWithOverdue: 0,
      emailsSent: 0,
      emailsFailed: 0,
      errors: [],
    }

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: logResult.timestamp,
        message: "Starting executive summary cron",
      })
    )

    // ========================================================================
    // GET EXECUTIVE USERS (roles with level >= EXECUTIVE_MIN_LEVEL)
    // ========================================================================
    const executives = await prisma.user.findMany({
      where: {
        dynamicRole: {
          level: { gte: EXECUTIVE_MIN_LEVEL },
          isClientRole: false,
        },
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        dynamicRole: {
          select: { name: true },
        },
      },
    })

    logResult.executivesCount = executives.length

    if (executives.length === 0) {
      console.warn(
        JSON.stringify({
          level: "warn",
          cronType: "executive-summary",
          timestamp: new Date().toISOString(),
          message: "No executive users found, skipping",
        })
      )

      return NextResponse.json({
        success: true,
        message: "No executive users to send summaries to",
        executivesCount: 0,
      })
    }

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Executive users found",
        executivesCount: logResult.executivesCount,
        executives: executives.map((e) => ({
          id: e.id,
          name: e.name,
          email: e.email,
          role: e.dynamicRole?.name,
        })),
      })
    )

    // ========================================================================
    // QUERY ALL PROJECTS WITH TASKS
    // ========================================================================
    const projects = await prisma.project.findMany({
      where: {
        deletedAt: null,
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
          },
        },
        tasks: {
          where: {
            deletedAt: null,
          },
          select: {
            id: true,
            status: true,
            endDate: true,
            priority: true,
          },
        },
      },
    })

    logResult.projectsAnalyzed = projects.length

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Projects queried successfully",
        projectsAnalyzed: logResult.projectsAnalyzed,
      })
    )

    // ========================================================================
    // CALCULATE OVERALL STATISTICS
    // ========================================================================
    const todayStart = getStartOfDay(new Date())

    const totalProjects = projects.length
    const activeProjects = projects.filter(
      (p) => !p.endDate || new Date(p.endDate) >= todayStart
    ).length

    const allTasks = projects.flatMap((p) => p.tasks)
    const totalTasks = allTasks.length
    const completedTasks = allTasks.filter((t) => t.status === TaskStatus.DONE).length
    const overdueTasks = allTasks.filter(
      (t) =>
        t.endDate &&
        new Date(t.endDate) < todayStart &&
        t.status !== TaskStatus.DONE &&
        t.status !== TaskStatus.CANCELLED
    ).length
    const completionPercentage =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

    const stats: ExecutiveStats = {
      totalProjects,
      activeProjects,
      totalTasks,
      completedTasks,
      overdueTasks,
      completionPercentage,
    }

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Overall statistics calculated",
        stats,
      })
    )

    // ========================================================================
    // CALCULATE PER-PROJECT OVERDUE COUNTS
    // ========================================================================
    const projectsWithOverdue: ProjectWithOverdue[] = projects
      .map((project) => {
        const projectTasks = project.tasks
        const projectCompleted = projectTasks.filter(
          (t) => t.status === TaskStatus.DONE
        ).length
        const projectOverdue = projectTasks.filter(
          (t) =>
            t.endDate &&
            new Date(t.endDate) < todayStart &&
            t.status !== TaskStatus.DONE &&
            t.status !== TaskStatus.CANCELLED
        ).length

        return {
          projectId: project.id,
          projectName: project.name,
          clientName: project.client.name,
          totalTasks: projectTasks.length,
          completedTasks: projectCompleted,
          overdueTasks: projectOverdue,
          completionPercentage:
            projectTasks.length > 0
              ? Math.round((projectCompleted / projectTasks.length) * 100)
              : 0,
        }
      })
      .filter((p) => p.overdueTasks > 0) // Only projects with overdue tasks
      .sort((a, b) => b.overdueTasks - a.overdueTasks) // Sort by most overdue

    logResult.projectsWithOverdue = projectsWithOverdue.length

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Projects with overdue tasks calculated",
        projectsWithOverdue: logResult.projectsWithOverdue,
      })
    )

    // ========================================================================
    // CALCULATE TEAM WORKLOAD DISTRIBUTION
    // ========================================================================
    const teamMembers = await prisma.user.findMany({
      where: {
        dynamicRole: { isClientRole: false },
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        assignedTasks: {
          where: {
            status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
            deletedAt: null,
          },
          select: {
            id: true,
            priority: true,
          },
        },
      },
    })

    const teamWorkload: TeamWorkload[] = teamMembers
      .map((user) => ({
        userName: user.name,
        email: user.email,
        totalTasks: user.assignedTasks.length,
        urgentTasks: user.assignedTasks.filter(
          (t) => t.priority === TaskPriority.URGENT
        ).length,
        highPriorityTasks: user.assignedTasks.filter(
          (t) => t.priority === TaskPriority.HIGH
        ).length,
      }))
      .filter((s) => s.totalTasks > 0) // Only users with active tasks
      .sort((a, b) => b.totalTasks - a.totalTasks) // Sort by most tasks

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Team workload calculated",
        teamMembersWithTasks: teamWorkload.length,
      })
    )

    // ========================================================================
    // SEND EXECUTIVE SUMMARY TO EACH LEADER
    // ========================================================================
    const weekDateRange = getWeekDateRange()

    console.log(
      JSON.stringify({
        level: "info",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Starting to send executive summaries",
        totalExecutives: executives.length,
      })
    )

    for (const exec of executives) {
      console.log(
        JSON.stringify({
          level: "info",
          cronType: "executive-summary",
          timestamp: new Date().toISOString(),
          message: "Attempting to send executive summary",
          executiveId: exec.id,
          executiveName: exec.name,
          executiveEmail: exec.email,
          executiveRole: exec.dynamicRole?.name,
        })
      )
      try {
        const result = await sendExecutiveSummaryEmail({
          to: exec.email,
          userName: exec.name,
          weekDateRange,
          stats,
          projectsWithOverdue,
          teamWorkload,
        })

        if (result.success) {
          logResult.emailsSent++
          console.log(
            JSON.stringify({
              level: "info",
              cronType: "executive-summary",
              timestamp: new Date().toISOString(),
              message: "Executive summary sent successfully",
              executiveId: exec.id,
              executiveName: exec.name,
              email: exec.email,
              role: exec.dynamicRole?.name,
            })
          )
        } else {
          logResult.emailsFailed++
          logResult.errors.push({
            email: exec.email,
            error: result.error
              ? JSON.stringify(result.error)
              : "Unknown error",
          })
          console.error(
            JSON.stringify({
              level: "error",
              cronType: "executive-summary",
              timestamp: new Date().toISOString(),
              message: "Failed to send executive summary",
              executiveId: exec.id,
              executiveName: exec.name,
              email: exec.email,
              error: result.error,
            })
          )
        }
      } catch (error) {
        logResult.emailsFailed++
        logResult.errors.push({
          email: exec.email,
          error: error instanceof Error ? error.message : "Unknown error",
        })
        console.error(
          JSON.stringify({
            level: "error",
            cronType: "executive-summary",
            timestamp: new Date().toISOString(),
            message: "Exception while sending executive summary",
            executiveId: exec.id,
            executiveName: exec.name,
            email: exec.email,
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
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Executive summary cron completed",
        summary: {
          executivesCount: logResult.executivesCount,
          projectsAnalyzed: logResult.projectsAnalyzed,
          projectsWithOverdue: logResult.projectsWithOverdue,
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
      executivesCount: logResult.executivesCount,
      projectsAnalyzed: logResult.projectsAnalyzed,
      projectsWithOverdue: logResult.projectsWithOverdue,
      emailsSent: logResult.emailsSent,
      emailsFailed: logResult.emailsFailed,
      errors: logResult.errors,
      stats,
    })
  } catch (error) {
    // ========================================================================
    // TOP-LEVEL ERROR HANDLING
    // ========================================================================
    console.error(
      JSON.stringify({
        level: "error",
        cronType: "executive-summary",
        timestamp: new Date().toISOString(),
        message: "Fatal error in executive summary cron",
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
