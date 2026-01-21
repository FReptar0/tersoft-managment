"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"

/**
 * Admin Cron Test Page
 *
 * This page allows manual testing of cron endpoints.
 * Only accessible to SUPERADMIN users.
 *
 * To use:
 * 1. Set CRON_SECRET environment variable in Vercel
 * 2. Visit /dashboard/admin-cron-test
 * 3. Click buttons to trigger cron jobs manually
 */

interface CronResult {
  endpoint: string
  success: boolean
  data?: any
  error?: string
  timestamp: string
}

export default function AdminCronTestPage() {
  const [results, setResults] = useState<CronResult[]>([])
  const [loading, setLoading] = useState<string | null>(null)
  const [cronSecret, setCronSecret] = useState("")

  const testCronEndpoint = async (endpoint: string, name: string) => {
    setLoading(endpoint)

    try {
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${cronSecret}`,
        },
      })

      const data = await response.json()

      const result: CronResult = {
        endpoint: name,
        success: response.ok,
        data: response.ok ? data : undefined,
        error: !response.ok ? data.error || "Unknown error" : undefined,
        timestamp: new Date().toISOString(),
      }

      setResults((prev) => [result, ...prev])
    } catch (error) {
      const result: CronResult = {
        endpoint: name,
        success: false,
        error: error instanceof Error ? error.message : "Network error",
        timestamp: new Date().toISOString(),
      }

      setResults((prev) => [result, ...prev])
    } finally {
      setLoading(null)
    }
  }

  const cronEndpoints = [
    {
      name: "Test Cron",
      path: "/api/cron/test",
      description: "Simple diagnostic endpoint to verify cron setup",
    },
    {
      name: "Daily Task Reminders",
      path: "/api/cron/daily-task-reminders",
      description: "Sends reminders for tasks due tomorrow and today",
    },
    {
      name: "Weekly Summary",
      path: "/api/cron/weekly-summary",
      description: "Sends weekly summaries to users with tasks",
    },
    {
      name: "Executive Summary",
      path: "/api/cron/executive-summary",
      description: "Sends executive summaries to leadership",
    },
  ]

  return (
    <div className="container mx-auto py-8 max-w-6xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Cron Jobs - Manual Testing</h1>
        <p className="text-muted-foreground">
          Test cron job endpoints manually. Requires CRON_SECRET from environment variables.
        </p>
      </div>

      {/* CRON_SECRET Input */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>CRON_SECRET</CardTitle>
          <CardDescription>
            Enter your CRON_SECRET to authenticate requests. This is set in Vercel environment variables.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <input
            type="password"
            value={cronSecret}
            onChange={(e) => setCronSecret(e.target.value)}
            placeholder="Enter CRON_SECRET..."
            className="w-full px-4 py-2 border rounded-md"
          />
          {!cronSecret && (
            <p className="text-sm text-amber-600 mt-2">
              ⚠️ You must enter the CRON_SECRET to test endpoints
            </p>
          )}
        </CardContent>
      </Card>

      {/* Cron Endpoints */}
      <div className="grid gap-4 mb-8">
        {cronEndpoints.map((endpoint) => (
          <Card key={endpoint.path}>
            <CardHeader>
              <CardTitle className="text-lg">{endpoint.name}</CardTitle>
              <CardDescription>{endpoint.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <code className="text-sm bg-muted px-2 py-1 rounded">
                  {endpoint.path}
                </code>
                <Button
                  onClick={() => testCronEndpoint(endpoint.path, endpoint.name)}
                  disabled={loading === endpoint.path || !cronSecret}
                >
                  {loading === endpoint.path ? "Running..." : "Test Endpoint"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div>
          <h2 className="text-2xl font-bold mb-4">Test Results</h2>
          <div className="space-y-4">
            {results.map((result, index) => (
              <Alert
                key={index}
                variant={result.success ? "default" : "destructive"}
              >
                <AlertDescription>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{result.endpoint}</span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(result.timestamp).toLocaleString()}
                      </span>
                    </div>

                    {result.success ? (
                      <div className="bg-green-50 dark:bg-green-950 p-3 rounded">
                        <p className="text-sm font-semibold text-green-800 dark:text-green-200 mb-2">
                          ✅ Success
                        </p>
                        <pre className="text-xs overflow-auto">
                          {JSON.stringify(result.data, null, 2)}
                        </pre>
                      </div>
                    ) : (
                      <div className="bg-red-50 dark:bg-red-950 p-3 rounded">
                        <p className="text-sm font-semibold text-red-800 dark:text-red-200 mb-2">
                          ❌ Error
                        </p>
                        <p className="text-sm text-red-700 dark:text-red-300">
                          {result.error}
                        </p>
                      </div>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            ))}
          </div>
        </div>
      )}

      {/* Instructions */}
      <Card className="mt-8 border-blue-200 dark:border-blue-800">
        <CardHeader>
          <CardTitle>📘 How to Use</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-semibold mb-2">1. Get CRON_SECRET</h3>
            <p className="text-sm text-muted-foreground">
              Go to Vercel Dashboard → Project Settings → Environment Variables → Find CRON_SECRET
            </p>
          </div>

          <div>
            <h3 className="font-semibold mb-2">2. Enter Secret Above</h3>
            <p className="text-sm text-muted-foreground">
              Paste the CRON_SECRET value into the input field above
            </p>
          </div>

          <div>
            <h3 className="font-semibold mb-2">3. Test Endpoints</h3>
            <p className="text-sm text-muted-foreground">
              Click "Test Endpoint" buttons to manually trigger cron jobs and see results
            </p>
          </div>

          <div>
            <h3 className="font-semibold mb-2">4. Check Results</h3>
            <p className="text-sm text-muted-foreground">
              View the response data below. Check emails to confirm delivery.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
