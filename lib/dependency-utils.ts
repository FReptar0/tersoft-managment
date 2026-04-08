import { prisma } from "@/lib/prisma"

/**
 * Detects if adding a dependency would create a circular chain
 * Uses DFS (Depth-First Search) algorithm
 *
 * Example: If A→B→C exists, and we try to add C→A, this would create a cycle
 *
 * @param predecessorId - The task that must complete first
 * @param dependentId - The task that depends on the predecessor
 * @returns true if adding this dependency would create a cycle
 */
export async function wouldCreateCycle(
  predecessorId: string,
  dependentId: string
): Promise<boolean> {
  // If predecessor depends on dependent (directly or transitively),
  // adding dependent→predecessor would create a cycle

  const visited = new Set<string>()

  /**
   * Check if there's a path from 'from' task to 'to' task through dependencies
   */
  async function hasPath(from: string, to: string): Promise<boolean> {
    if (from === to) return true
    if (visited.has(from)) return false

    visited.add(from)

    // Find all tasks that 'from' depends on (its predecessors)
    const dependencies = await prisma.taskDependency.findMany({
      where: { dependentId: from },
      select: { predecessorId: true },
    })

    // Recursively check if any predecessor has a path to 'to'
    for (const dep of dependencies) {
      if (await hasPath(dep.predecessorId, to)) {
        return true
      }
    }

    return false
  }

  // Check if the dependent task already has a path back to the predecessor
  // If it does, adding predecessor→dependent would create a cycle
  return await hasPath(dependentId, predecessorId)
}

/**
 * Validates that both tasks exist and belong to the same project
 *
 * @param predecessorId - The predecessor task ID
 * @param dependentId - The dependent task ID
 * @returns Object with validation result and error message if invalid
 */
export async function validateDependencyTasks(
  predecessorId: string,
  dependentId: string
): Promise<{ valid: boolean; error?: string }> {
  // Fetch both tasks
  const [predecessor, dependent] = await Promise.all([
    prisma.task.findUnique({
      where: { id: predecessorId, deletedAt: null },
      select: { id: true, projectId: true, name: true },
    }),
    prisma.task.findUnique({
      where: { id: dependentId, deletedAt: null },
      select: { id: true, projectId: true, name: true },
    }),
  ])

  if (!predecessor) {
    return { valid: false, error: "Predecessor task not found" }
  }

  if (!dependent) {
    return { valid: false, error: "Dependent task not found" }
  }

  // Check if they're in the same project
  if (predecessor.projectId !== dependent.projectId) {
    return { valid: false, error: "Tasks must be in the same project" }
  }

  // Check if dependency already exists
  const existingDependency = await prisma.taskDependency.findFirst({
    where: {
      predecessorId,
      dependentId,
    },
  })

  if (existingDependency) {
    return { valid: false, error: "This dependency already exists" }
  }

  return { valid: true }
}
