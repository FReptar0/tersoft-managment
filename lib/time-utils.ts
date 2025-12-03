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
