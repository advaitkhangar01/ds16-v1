-- Project-to-vendor assignments used by the project vendor API.
CREATE TABLE IF NOT EXISTS project_vendors (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, vendor_id)
);

CREATE INDEX IF NOT EXISTS idx_project_vendors_vendor_id ON project_vendors(vendor_id);
