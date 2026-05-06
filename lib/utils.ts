import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Returns the last calendar day of a given month. `month` is 1-12. Handles leap
// years correctly by using the JS Date trick of day=0 of the next month.
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}
