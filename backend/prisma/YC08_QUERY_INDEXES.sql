-- YC08: run in the Supabase SQL editor after YC04. Additive only; safe to run more than once.
-- These match the date filters on the finance report. Each index adds a little write cost.
CREATE INDEX IF NOT EXISTS yc08_maintenance_performed_idx ON public."MaintenanceRecord" ("performedAt");
CREATE INDEX IF NOT EXISTS yc08_warranty_date_idx ON public."WarrantyRecord" ("date");
CREATE INDEX IF NOT EXISTS yc08_deposit_payment_created_idx ON public."CarDepositPayment" ("createdAt");
CREATE INDEX IF NOT EXISTS yc08_deposit_refund_created_idx ON public."CarDepositRefund" ("createdAt");
CREATE INDEX IF NOT EXISTS yc08_commission_created_idx ON public."SaleCommission" ("createdAt");
CREATE INDEX IF NOT EXISTS yc08_document_created_idx ON public."VehicleDocument" ("createdAt");
