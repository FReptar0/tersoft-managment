"use client"

import { Toaster } from "sileo"
import { useTheme } from "next-themes"

export function ThemedToaster() {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"

  return (
    <Toaster
      position="top-right"
      options={{
        fill: isDark ? "#1c1c1c" : "#fafafa",
        styles: isDark
          ? {
              description: "!text-neutral-300",
              button: "!text-neutral-200 !bg-white/10 hover:!bg-white/20",
            }
          : {
              description: "!text-neutral-600",
              button: "!text-neutral-700 !bg-black/8 hover:!bg-black/15",
            },
      }}
    />
  )
}
