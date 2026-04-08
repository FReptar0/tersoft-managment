/**
 * Email Rate Limiter with Exponential Backoff
 *
 * Provides rate limiting and retry logic for email sending to avoid
 * 429 rate limit errors from Resend API.
 *
 * Resend rate limits:
 * - Free: 2 emails/second
 * - Paid: ~10 emails/second
 *
 * We enforce a minimum delay between the COMPLETION of one API call
 * and the START of the next, ensuring Resend sees properly spaced requests
 * regardless of network latency variation.
 */

// Configuration
const MIN_DELAY_MS = 500 // Minimum delay between email completions (safe for 2/sec limit)
const MAX_RETRIES = 3
const INITIAL_BACKOFF_MS = 1000 // Start with 1 second backoff
const MAX_BACKOFF_MS = 30000 // Max 30 seconds backoff

// Track when the last email API call COMPLETED (not started)
let lastEmailCompletedAt = 0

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
 * Key: we track when the last API call COMPLETED, then wait MIN_DELAY_MS
 * before starting the next one. This ensures Resend sees properly spaced
 * requests regardless of variable network latency.
 *
 * @param sendFn - The function that sends the email
 * @param emailIdentifier - Optional identifier for logging (e.g., recipient email)
 * @returns The result from sendFn or throws after max retries
 */
export async function sendWithRateLimitAndRetry<T>(
  sendFn: EmailSendFunction<T>,
  emailIdentifier?: string
): Promise<T> {
  let lastError: unknown

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    // Wait for rate limit: ensure MIN_DELAY_MS since last email COMPLETED
    const now = Date.now()
    const timeSinceLastCompletion = now - lastEmailCompletedAt
    const waitTime = Math.max(0, MIN_DELAY_MS - timeSinceLastCompletion)

    if (waitTime > 0) {
      await sleep(waitTime)
    }

    try {
      const result = await sendFn()
      // Update timestamp AFTER the API call completes successfully
      lastEmailCompletedAt = Date.now()
      return result
    } catch (error) {
      // Update timestamp even on failure to avoid hammering the API
      lastEmailCompletedAt = Date.now()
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
