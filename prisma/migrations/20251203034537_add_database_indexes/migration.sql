-- CreateIndex
CREATE INDEX "activities_monthlyReportId_idx" ON "activities"("monthlyReportId");

-- CreateIndex
CREATE INDEX "client_contacts_clientId_idx" ON "client_contacts"("clientId");

-- CreateIndex
CREATE INDEX "monthly_reports_clientId_idx" ON "monthly_reports"("clientId");

-- CreateIndex
CREATE INDEX "monthly_reports_projectId_idx" ON "monthly_reports"("projectId");

-- CreateIndex
CREATE INDEX "monthly_reports_consultantId_idx" ON "monthly_reports"("consultantId");

-- CreateIndex
CREATE INDEX "monthly_reports_year_month_idx" ON "monthly_reports"("year", "month");

-- CreateIndex
CREATE INDEX "monthly_reports_deletedAt_idx" ON "monthly_reports"("deletedAt");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_deletedAt_idx" ON "users"("deletedAt");
