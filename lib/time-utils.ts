/**
 * Convert minutes to decimal hours
 * @param minutes - Number of minutes
 * @returns Decimal hours (e.g., 30 minutes = 0.50 hours)
 */
export function minutesToDecimal(minutes: number): number {
  return Number((minutes / 60).toFixed(2))
}

/**
 * Convert decimal hours to minutes
 * @param hours - Decimal hours
 * @returns Number of minutes
 */
export function decimalToMinutes(hours: number): number {
  return Math.round(hours * 60)
}

/**
 * Calculate hours between start and end time
 * @param startTime - Start time in HH:MM format
 * @param endTime - End time in HH:MM format
 * @returns Decimal hours
 */
export function calculateHoursBetween(startTime: string, endTime: string): number {
  if (!startTime || !endTime) return 0

  const [startHour, startMinute] = startTime.split(':').map(Number)
  const [endHour, endMinute] = endTime.split(':').map(Number)

  const startTotalMinutes = startHour * 60 + startMinute
  const endTotalMinutes = endHour * 60 + endMinute

  let differenceMinutes = endTotalMinutes - startTotalMinutes

  // Handle case where end time is on the next day
  if (differenceMinutes < 0) {
    differenceMinutes += 24 * 60
  }

  return minutesToDecimal(differenceMinutes)
}

/**
 * Format decimal hours to readable format
 * @param hours - Decimal hours
 * @returns Formatted string (e.g., "2.50 hours (2h 30m)")
 */
export function formatHours(hours: number): string {
  const totalMinutes = Math.round(hours * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60

  if (h === 0) {
    return `${hours.toFixed(2)} hours (${m}m)`
  }
  if (m === 0) {
    return `${hours.toFixed(2)} hours (${h}h)`
  }
  return `${hours.toFixed(2)} hours (${h}h ${m}m)`
}

/**
 * Parse a date string safely to avoid timezone issues.
 * When parsing "YYYY-MM-DD" strings, JavaScript interprets them as UTC midnight,
 * which can shift to the previous day in timezones behind UTC.
 * This function handles both ISO strings with time and date-only strings correctly.
 * 
 * @param dateString - Date string in YYYY-MM-DD or ISO format
 * @returns Date object in local timezone, or undefined if input is empty
 */
export function parseDate(dateString: string | null | undefined): Date | undefined {
  if (!dateString) return undefined
  
  // If it's just a date (YYYY-MM-DD), parse it as local time
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [year, month, day] = dateString.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  
  // If it's an ISO string with time component, extract just the date part and parse as local
  // This handles "2024-01-17T00:00:00.000Z" format
  if (dateString.includes('T')) {
    const datePart = dateString.split('T')[0]
    const [year, month, day] = datePart.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  
  // Fallback to standard Date parsing
  return new Date(dateString)
}
