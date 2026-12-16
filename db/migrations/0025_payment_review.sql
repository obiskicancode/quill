ALTER TABLE payments
ADD COLUMN recorded_by UUID REFERENCES staff_users (id),
ADD COLUMN reconciliation_note TEXT;
