-- GARAGE OS: hồ sơ xe giữ lịch sử mỗi lần lưu, không xóa hồ sơ hiện tại.
-- Chạy trên database đã có bảng VehicleDocument. Không sửa dữ liệu cũ.
BEGIN;
CREATE TABLE IF NOT EXISTS "VehicleDocumentEvent" (
  "id" TEXT PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "VehicleDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "carId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "customerName" TEXT NOT NULL,
  "customerPhone" TEXT NOT NULL,
  "destinationProvince" TEXT NOT NULL,
  "cost" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "note" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "VehicleDocumentEvent_carId_createdAt_idx" ON "VehicleDocumentEvent" ("carId", "createdAt");
CREATE INDEX IF NOT EXISTS "VehicleDocumentEvent_status_createdAt_idx" ON "VehicleDocumentEvent" ("status", "createdAt");
ALTER TABLE public."VehicleDocumentEvent" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."VehicleDocumentEvent" FROM anon, authenticated;
COMMIT;
