/**
 * Email Rate Limiter with Exponential Backoff
 *
 * Provides rate limiting and retry logic for email sending to avoid
 * 429 rate limit errors from Resend API.
 *
 * Resend rate limits:
 * - Free: 3 emails/second
 * - Paid: ~10 emails/second
 *
 * We use a conservative 2 emails/second (500ms between emails) to be safe.
 */

// Configuration
const MIN_DELAY_MS = 500 // Minimum delay between emails (500ms = 2 emails/second)
const MAX_RETRIES = 3
const INITIAL_BACKOFF_MS = 1000 // Start with 1 second backoff
const MAX_BACKOFF_MS = 30000 // Max 30 seconds backoff

// Track the last email sent time for rate limiting
let lastEmailSentAt = 0

/**
 * Wait for the minimum delay between emails
 */
export async function waitForRateLimit(): Promise<void> {
  const now = Date.now()
  const timeSinceLastEmail = now - lastEmailSentAt
  const waitTime = Math.max(0, MIN_DELAY_MS - timeSinceLastEmail)

  if (waitTime > 0) {
    await sleep(waitTime)
  }

  lastEmailSentAt = Date.now()
}

/**
 * Sleep for a specified number of milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Calculate exponential backoff delay
 */
function calculateBackoff(attempt: number): number {
  const backoff = INITIAL_BACKOFF_MS * Math.pow(2, attempt)
  // Add jitter (0-10% random variation) to prevent thundering herd
  const jitter = backoff * Math.random() * 0.1
  return Math.min(backoff + jitter, MAX_BACKOFF_MS)
}

/**
 * Check if an error is a rate limit error (429)
 */
function isRateLimitError(error: unknown): boolean {
  if (error && typeof error === "object") {
    // Resend error format
    if ("statusCode" in error && error.statusCode === 429) {
      return true
    }
    // Generic error with status
    if ("status" in error && error.status === 429) {
      return true
    }
    // Error message contains rate limit indication
    if ("message" in error && typeof error.message === "string") {
      const msg = error.message.toLowerCase()
      return msg.includes("rate limit") || msg.includes("429") || msg.includes("too many")
    }
  }
  return false
}

export type EmailSendFunction<T> = () => Promise<T>

/**
 * Send an email with rate limiting and retry logic
 *
 * @param sendFn - The function that sends the email
 * @param emailIdentifier - Optional identifier for logging (e.g., recipient email)
 * @returns The result from sendFn or throws after max retries
 */
export async function sendWithRateLimitAndRetry<T>(
  sendFn: EmailSendFunction<T>,
  emailIdentifier?: string
): Promise<T> {
  // Wait for rate limit before attempting
  await waitForRateLimit()

  let lastError: unknown

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const result = await sendFn()
      return result
    } catch (error) {
      lastError = error

      if (isRateLimitError(error)) {
        const backoffMs = calculateBackoff(attempt)
        console.warn(
          JSON.stringify({
            level: "warn",
            service: "email-rate-limiter",
            timestamp: new Date().toISOString(),
            message: "Rate limit hit, retrying with backoff",
            emailIdentifier,
            attempt: attempt + 1,
            maxRetries: MAX_RETRIES,
            backoffMs,
          })
        )

        // If this is not the last retry, wait and try again
        if (attempt < MAX_RETRIES - 1) {
          await sleep(backoffMs)
          // Update last email time to account for the backoff
          lastEmailSentAt = Date.now()
          continue
        }
      }

      // For non-rate-limit errors, throw immediately
      throw error
    }
  }

  // If we've exhausted all retries
  console.error(
    JSON.stringify({
      level: "error",
      service: "email-rate-limiter",
      timestamp: new Date().toISOString(),
      message: "Max retries exceeded for email send",
      emailIdentifier,
      error: lastError instanceof Error ? lastError.message : String(lastError),
    })
  )

  throw lastError
}

/**
 * Batch send emails with rate limiting
 * Useful for sending multiple emails in sequence with proper throttling
 *
 * @param emails - Array of email send functions
 * @param onProgress - Optional callback for progress reporting
 */
export async function sendBatchWithRateLimit<T>(
  emails: Array<{ sendFn: EmailSendFunction<T>; identifier?: string }>,
  onProgress?: (sent: number, total: number, failed: number) => void
): Promise<{ sent: number; failed: number; errors: Array<{ identifier?: string; error: unknown }> }> {
  const results = {
    sent: 0,
    failed: 0,
    errors: [] as Array<{ identifier?: string; error: unknown }>,
  }

  for (let i = 0; i < emails.length; i++) {
    const { sendFn, identifier } = emails[i]

    try {
      await sendWithRateLimitAndRetry(sendFn, identifier)
      results.sent++
    } catch (error) {
      results.failed++
      results.errors.push({ identifier, error })
    }

    if (onProgress) {
      onProgress(results.sent, emails.length, results.failed)
    }
  }

  return results
}
