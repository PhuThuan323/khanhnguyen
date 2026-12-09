-- GARAGE OS - cash handed from admin to an employee (not an operating expense).
-- BACK UP DATABASE FIRST. This file only adds a table.
BEGIN;
CREATE TABLE IF NOT EXISTS "EmployeeHandover" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "amount" DECIMAL(15,2) NOT NULL,
  "note" TEXT,
  "date" TIMESTAMP(3) NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeHandover_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "EmployeeHandover_employeeId_date_idx" ON "EmployeeHandover"("employeeId", "date");
CREATE INDEX IF NOT EXISTS "EmployeeHandover_date_idx" ON "EmployeeHandover"("date");
COMMIT;
