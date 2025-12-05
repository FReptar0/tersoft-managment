import { cva, type VariantProps } from "class-variance-authority"

const alertVariants = cva(
  "rounded-md p-4 border",
  {
    variants: {
      variant: {
        info: "bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800",
        warning: "bg-yellow-50 border-yellow-200 dark:bg-yellow-900/20 dark:border-yellow-800",
        error: "bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800",
        success: "bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  }
)

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  children: React.ReactNode
}

export function Alert({ variant, children, className, ...props }: AlertProps) {
  const textColorClass =
    variant === "info" ? "text-blue-800 dark:text-blue-300" :
    variant === "warning" ? "text-yellow-800 dark:text-yellow-300" :
    variant === "error" ? "text-red-800 dark:text-red-300" :
    variant === "success" ? "text-green-800 dark:text-green-300" :
    "text-blue-800 dark:text-blue-300"

  return (
    <div className={`${alertVariants({ variant })} ${className || ""}`} {...props}>
      <div className={`text-sm ${textColorClass}`}>
        {children}
      </div>
    </div>
  )
}
