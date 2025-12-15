import { Card, CardContent, CardHeader } from "@/components/ui/card"

export function ReportListSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {[1, 2].map((year) => (
        <div key={year} className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-8 w-20 bg-muted rounded" />
            <div className="h-5 w-24 bg-muted rounded" />
          </div>

          {[1, 2].map((period) => (
            <Card key={period}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-5 bg-muted rounded" />
                    <div className="h-6 w-32 bg-muted rounded" />
                  </div>
                  <div className="h-6 w-20 bg-muted rounded-full" />
                </div>
              </CardHeader>
              <CardContent>
                {/* Desktop Skeleton */}
                <div className="hidden md:block space-y-3">
                  {[1, 2, 3].map((row) => (
                    <div key={row} className="flex items-center gap-4">
                      <div className="h-4 w-4 bg-muted rounded" />
                      <div className="h-4 flex-1 bg-muted rounded" />
                      <div className="h-4 w-24 bg-muted rounded" />
                      <div className="h-4 w-24 bg-muted rounded" />
                      <div className="h-4 w-16 bg-muted rounded" />
                      <div className="h-4 w-16 bg-muted rounded" />
                      <div className="h-6 w-20 bg-muted rounded-full" />
                      <div className="h-8 w-16 bg-muted rounded" />
                    </div>
                  ))}
                </div>

                {/* Mobile Skeleton */}
                <div className="md:hidden space-y-4">
                  {[1, 2, 3].map((card) => (
                    <div key={card} className="border rounded-lg p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <div className="flex gap-2">
                          <div className="h-4 w-4 bg-muted rounded" />
                          <div className="h-6 w-20 bg-muted rounded-full" />
                        </div>
                        <div className="flex gap-2">
                          <div className="h-8 w-8 bg-muted rounded" />
                          <div className="h-8 w-8 bg-muted rounded" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-4 w-full bg-muted rounded" />
                        <div className="h-4 w-3/4 bg-muted rounded" />
                        <div className="h-4 w-2/3 bg-muted rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ))}
    </div>
  )
}
