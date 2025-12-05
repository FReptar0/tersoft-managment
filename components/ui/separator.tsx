import * as React from "react"

export interface SeparatorProps extends React.HTMLAttributes<HTMLHRElement> {}

const Separator = React.forwardRef<HTMLHRElement, SeparatorProps>(
  ({ className = "", ...props }, ref) => (
    <hr
      ref={ref}
      className={`shrink-0 bg-border h-[1px] w-full ${className}`}
      {...props}
    />
  )
)
Separator.displayName = "Separator"

export { Separator }
