-- M11: Asset Verification and Reconciliation

-- 1. Verification Campaigns

CREATE TABLE IF NOT EXISTS verification_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    campaign_name VARCHAR(200) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'Planned'
        CHECK (status IN ('Planned', 'In Progress', 'Completed', 'Cancelled')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Verification Assignments

CREATE TABLE IF NOT EXISTS verification_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    campaign_id UUID NOT NULL REFERENCES verification_campaigns(id),
    assigned_to UUID NOT NULL REFERENCES users(id),
    location_id UUID REFERENCES locations(id),
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(30) NOT NULL DEFAULT 'Assigned'
);

-- 3. Verification Records

CREATE TABLE IF NOT EXISTS verification_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    campaign_id UUID NOT NULL REFERENCES verification_campaigns(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    verification_status VARCHAR(30) NOT NULL
        CHECK (verification_status IN (
            'Verified',
            'Not Found',
            'Damaged',
            'Mismatched',
            'Relocated',
            'Unassigned',
            'Under Investigation'
        )),
    verified_by UUID REFERENCES users(id),
    verified_at TIMESTAMP,
    gps_latitude NUMERIC(10,7),
    gps_longitude NUMERIC(10,7),
    photograph_storage_key VARCHAR(500),
    remarks TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, campaign_id, asset_id)
);

-- 4. Verification Discrepancies

CREATE TABLE IF NOT EXISTS verification_discrepancies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    verification_record_id UUID NOT NULL
        REFERENCES verification_records(id),
    discrepancy_type VARCHAR(100) NOT NULL,
    corrective_action TEXT,
    assigned_to UUID REFERENCES users(id),
    status VARCHAR(30) NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
    resolved_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);