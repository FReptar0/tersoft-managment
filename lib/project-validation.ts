import { prisma } from "@/lib/prisma"
import { ProjectType, ProjectStatus } from "@prisma/client"

export interface PublishValidationResult {
  canPublish: boolean
  errors: string[]
  warnings: string[]
}

/**
 * Validates if a project can be published (moved to ACTIVE status)
 */
export async function validateProjectPublishing(
  projectId: string
): Promise<PublishValidationResult> {
  const result: PublishValidationResult = {
    canPublish: true,
    errors: [],
    warnings: []
  }

  // 1. Get project with all tasks
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      tasks: {
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          wbsCode: true,
          startDate: true,
          endDate: true
        }
      },
      responsible: {
        select: { id: true, name: true }
      }
    }
  })

  if (!project) {
    result.canPublish = false
    result.errors.push("Proyecto no encontrado")
    return result
  }

  // 2. Check project type is set
  if (!project.type) {
    result.canPublish = false
    result.errors.push("Debe seleccionar el tipo de proyecto antes de publicar")
    return result
  }

  // 3. INTERNAL projects don't need publishing
  if (project.type === ProjectType.INTERNAL) {
    result.warnings.push("Los proyectos INTERNOS no requieren publicación")
    return result
  }

  // 4. Check responsible is assigned
  if (!project.responsibleId) {
    result.canPublish = false
    result.errors.push("Debe asignar un responsable al proyecto")
  }

  // 5. Check all tasks have dates
  const tasksWithoutDates = project.tasks.filter(
    (task) => !task.startDate || !task.endDate
  )

  if (tasksWithoutDates.length > 0) {
    result.canPublish = false
    result.errors.push(
      `${tasksWithoutDates.length} tarea(s) sin fechas de inicio o fin:`
    )
    tasksWithoutDates.slice(0, 5).forEach((task) => {
      const missing = []
      if (!task.startDate) missing.push("inicio")
      if (!task.endDate) missing.push("fin")
      result.errors.push(
        `  - ${task.wbsCode || task.id}: ${task.name} (falta fecha de ${missing.join(" y ")})`
      )
    })
    if (tasksWithoutDates.length > 5) {
      result.errors.push(`  ... y ${tasksWithoutDates.length - 5} más`)
    }
  }

  // 6. Check project has dates
  if (!project.startDate) {
    result.canPublish = false
    result.errors.push("El proyecto debe tener una fecha de inicio")
  }

  if (!project.endDate) {
    result.canPublish = false
    result.errors.push("El proyecto debe tener una fecha de fin")
  }

  return result
}

/**
 * Checks if a project's dates are locked
 */
export function areProjectDatesLocked(project: {
  type: ProjectType | null
  status: ProjectStatus
}): boolean {
  // Only IMPLEMENTATION projects in ACTIVE status have locked dates
  return (
    project.type === ProjectType.IMPLEMENTATION &&
    project.status === ProjectStatus.ACTIVE
  )
}

/**
 * Checks if a project allows reverting DONE status
 */
export function canRevertDoneStatus(project: {
  type: ProjectType | null
  status: ProjectStatus
}): boolean {
  // Cannot revert DONE if dates are locked
  return !areProjectDatesLocked(project)
}
