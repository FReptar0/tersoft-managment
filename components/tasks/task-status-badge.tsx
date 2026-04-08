import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

type TaskStatus = "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"

type TaskStatusBadgeProps = {
  status: TaskStatus
  className?: string
}

export function TaskStatusBadge({ status, className }: TaskStatusBadgeProps) {
  const getStatusConfig = () => {
    switch (status) {
      case "TODO":
        return {
          label: "To Do",
          className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
        }
      case "IN_PROGRESS":
        return {
          label: "In Progress",
          className: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
        }
      case "BLOCKED":
        return {
          label: "Blocked",
          className: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
        }
      case "REVIEW":
        return {
          label: "Review",
          className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
        }
      case "DONE":
        return {
          label: "Done",
          className: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
        }
      case "CANCELLED":
        return {
          label: "Cancelled",
          className: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400 line-through",
        }
      default:
        return {
          label: status,
          className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
        }
    }
  }

  const config = getStatusConfig()

  return (
    <Badge variant="default" className={cn(config.className, className)}>
      {config.label}
    </Badge>
  )
}
