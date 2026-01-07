import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { ArrowDown, ArrowUp, Minus, AlertTriangle } from "lucide-react"

type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT"

type TaskPriorityBadgeProps = {
  priority: TaskPriority
  className?: string
  showIcon?: boolean
}

export function TaskPriorityBadge({
  priority,
  className,
  showIcon = false
}: TaskPriorityBadgeProps) {
  const getPriorityConfig = () => {
    switch (priority) {
      case "LOW":
        return {
          label: "Low",
          icon: ArrowDown,
          className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
        }
      case "MEDIUM":
        return {
          label: "Medium",
          icon: Minus,
          className: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
        }
      case "HIGH":
        return {
          label: "High",
          icon: ArrowUp,
          className: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
        }
      case "URGENT":
        return {
          label: "Urgent",
          icon: AlertTriangle,
          className: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
        }
      default:
        return {
          label: priority,
          icon: Minus,
          className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
        }
    }
  }

  const config = getPriorityConfig()
  const Icon = config.icon

  return (
    <Badge variant="default" className={cn(config.className, className)}>
      {showIcon && <Icon className="mr-1 h-3 w-3" />}
      {config.label}
    </Badge>
  )
}
