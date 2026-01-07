import Papa from "papaparse"

export interface WBSRow {
  id: string // WBS code like "1.1", "1.1.1"
  deliverable: string // Task name/deliverable
  description: string // Task description
}

export interface ParsedTask {
  wbsCode: string
  name: string
  description: string
  level: number
  parentCode: string | null
  order: number
}

export interface WBSParseResult {
  success: boolean
  tasks: ParsedTask[]
  errors: string[]
}

/**
 * Parse a WBS code to determine its level and parent code
 * Example: "1.1.2" => { level: 3, parentCode: "1.1" }
 */
export function parseWbsCode(code: string): {
  level: number
  parentCode: string | null
} {
  const parts = code.trim().split(".")
  const level = parts.length
  const parentCode = parts.length > 1 ? parts.slice(0, -1).join(".") : null
  return { level, parentCode }
}

/**
 * Parse CSV content into WBS rows
 */
export function parseCSV(csvContent: string): Promise<WBSParseResult> {
  return new Promise((resolve) => {
    const errors: string[] = []
    const tasks: ParsedTask[] = []

    Papa.parse<string[]>(csvContent, {
      header: false,
      skipEmptyLines: true,
      complete: (results) => {
        // Skip header row if it exists
        const rows = results.data.filter((row, index) => {
          // Skip if row is empty or appears to be a header
          if (!row || row.length < 2) return false
          if (index === 0) {
            const firstCell = row[0]?.toLowerCase() || ""
            // Check if it looks like a header
            if (
              firstCell.includes("code") ||
              firstCell.includes("id") ||
              firstCell.includes("wbs") ||
              firstCell.includes("código") ||
              firstCell.includes("codigo")
            ) {
              return false
            }
          }
          return true
        })

        // Process each row
        rows.forEach((row, index) => {
          try {
            const [id, deliverable, description] = row

            if (!id || !deliverable) {
              errors.push(
                `Row ${index + 1}: Missing required fields (ID or Deliverable)`
              )
              return
            }

            const { level, parentCode } = parseWbsCode(id)

            tasks.push({
              wbsCode: id.trim(),
              name: deliverable.trim(),
              description: description?.trim() || "",
              level,
              parentCode,
              order: index,
            })
          } catch (error) {
            errors.push(
              `Row ${index + 1}: ${error instanceof Error ? error.message : "Unknown error"}`
            )
          }
        })

        // Validate parent references
        const wbsCodes = new Set(tasks.map((t) => t.wbsCode))
        tasks.forEach((task) => {
          if (task.parentCode && !wbsCodes.has(task.parentCode)) {
            errors.push(
              `Task "${task.wbsCode}" references parent "${task.parentCode}" which doesn't exist`
            )
          }
        })

        resolve({
          success: errors.length === 0,
          tasks,
          errors,
        })
      },
      error: (error: Error) => {
        resolve({
          success: false,
          tasks: [],
          errors: [`CSV parsing error: ${error.message}`],
        })
      },
    })
  })
}

/**
 * Validate WBS structure for circular dependencies and orphaned nodes
 */
export function validateWBSStructure(tasks: ParsedTask[]): string[] {
  const errors: string[] = []
  const wbsCodeMap = new Map(tasks.map((t) => [t.wbsCode, t]))

  // Check for circular dependencies
  tasks.forEach((task) => {
    const visited = new Set<string>()
    let current = task.wbsCode

    while (current) {
      if (visited.has(current)) {
        errors.push(`Circular dependency detected involving task "${current}"`)
        break
      }

      visited.add(current)
      const currentTask = wbsCodeMap.get(current)
      if (!currentTask || !currentTask.parentCode) break
      current = currentTask.parentCode
    }
  })

  // Check for orphaned nodes (parent doesn't exist)
  tasks.forEach((task) => {
    if (task.parentCode && !wbsCodeMap.has(task.parentCode)) {
      errors.push(
        `Task "${task.wbsCode}" has parent "${task.parentCode}" which doesn't exist`
      )
    }
  })

  return errors
}

/**
 * Sort tasks in hierarchical order (parents before children)
 */
export function sortTasksHierarchically(tasks: ParsedTask[]): ParsedTask[] {
  const sorted: ParsedTask[] = []
  const processed = new Set<string>()

  function addTaskAndChildren(wbsCode: string) {
    if (processed.has(wbsCode)) return

    const task = tasks.find((t) => t.wbsCode === wbsCode)
    if (!task) return

    sorted.push(task)
    processed.add(wbsCode)

    // Add children
    const children = tasks
      .filter((t) => t.parentCode === wbsCode)
      .sort((a, b) => a.wbsCode.localeCompare(b.wbsCode))

    children.forEach((child) => addTaskAndChildren(child.wbsCode))
  }

  // Start with root tasks (no parent)
  const rootTasks = tasks
    .filter((t) => !t.parentCode)
    .sort((a, b) => a.wbsCode.localeCompare(b.wbsCode))

  rootTasks.forEach((root) => addTaskAndChildren(root.wbsCode))

  return sorted
}
