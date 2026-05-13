import { Prisma, ReportAuditAction } from "@prisma/client"

// Helper for writing a single ReportAuditLog row from inside the same
// prisma.$transaction that performs the mutation. Callers must pass the tx
// client (Prisma.TransactionClient), not the bare prisma instance — that's
// what guarantees atomicity (failed mutation → no audit row).
//
// See docs/adr/0005-report-mutation-audit-log.md for the payload conventions.

export type ReportAuditPayloadObject = Record<string, unknown>

export type ReportAuditWriteInput = {
  reportId: string
  userId: string
  action: ReportAuditAction
  before?: ReportAuditPayloadObject | null
  after?: ReportAuditPayloadObject | null
  metadata?: ReportAuditPayloadObject
}

export async function writeReportAudit(
  tx: Prisma.TransactionClient,
  input: ReportAuditWriteInput
): Promise<void> {
  // The Json column accepts any JSON-serializable value at runtime, but
  // Prisma's InputJsonValue type explicitly excludes `null` (it has the
  // JsonNull sentinel for column-level nulls only). We need nested nulls in
  // the before/after objects (e.g. `{ deletedAt: null }`), so we cast through
  // unknown at the boundary. The runtime serialization is fine because the
  // payload is a plain JSON-shaped object.
  const payload = {
    before: input.before ?? null,
    after: input.after ?? null,
    metadata: input.metadata ?? {},
  } as unknown as Prisma.InputJsonValue

  await tx.reportAuditLog.create({
    data: {
      reportId: input.reportId,
      userId: input.userId,
      action: input.action,
      payload,
    },
  })
}
