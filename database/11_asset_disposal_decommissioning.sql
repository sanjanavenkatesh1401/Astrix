
-- M13: Asset Disposal and Decommissioning

-- 1. Asset Disposal Records
CREATE TABLE IF NOT EXISTS asset_disposals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    disposal_reference VARCHAR(100) NOT NULL,
    disposal_reason TEXT NOT NULL,
    condition_assessment TEXT,
    disposal_method VARCHAR(50) NOT NULL
        CHECK (disposal_method IN (
            'Sold',
            'Recycled',
            'Donated',
            'Destroyed',
            'Returned to Lessor'
        )),
    requested_by UUID NOT NULL REFERENCES users(id),
    approved_by UUID REFERENCES users(id),
    approval_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (approval_status IN (
            'Pending',
            'Approved',
            'Rejected'
        )),
    requires_data_sanitization BOOLEAN NOT NULL DEFAULT FALSE,
    financial_closure_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (financial_closure_status IN (
            'Pending',
            'Completed'
        )),
    financial_closure_date DATE,
    final_asset_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (final_asset_status IN (
            'Pending',
            'Retired',
            'Disposed'
        )),
    disposal_date DATE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id),

    UNIQUE (tenant_id, disposal_reference)
);

-- 2. Disposal Evidence Records
CREATE TABLE IF NOT EXISTS asset_disposal_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    disposal_id UUID NOT NULL REFERENCES asset_disposals(id),
    evidence_type VARCHAR(40) NOT NULL
        CHECK (evidence_type IN (
            'Data Sanitization',
            'Physical Destruction',
            'Vendor Acknowledgement',
            'Disposal Certificate',
            'Condition Photograph',
            'Other'
        )),
    sanitization_method VARCHAR(150),
    evidence_date DATE,
    performed_by UUID REFERENCES users(id),
    vendor_id UUID REFERENCES vendors(id),
    storage_key TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id)
);

-- Indexes for faster searches
CREATE INDEX IF NOT EXISTS idx_asset_disposals_tenant
ON asset_disposals(tenant_id);

CREATE INDEX IF NOT EXISTS idx_asset_disposals_asset
ON asset_disposals(asset_id);

CREATE INDEX IF NOT EXISTS idx_asset_disposals_status
ON asset_disposals(approval_status, final_asset_status);

CREATE INDEX IF NOT EXISTS idx_disposal_evidence_tenant
ON asset_disposal_evidence(tenant_id);

CREATE INDEX IF NOT EXISTS idx_disposal_evidence_disposal
ON asset_disposal_evidence(disposal_id);
