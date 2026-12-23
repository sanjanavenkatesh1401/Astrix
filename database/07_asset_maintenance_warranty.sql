-- M09: Asset Maintenance and Warranty

-- 1. Asset Maintenance

CREATE TABLE IF NOT EXISTS asset_maintenance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),

    maintenance_type VARCHAR(30) NOT NULL
        CHECK (maintenance_type IN ('Preventive', 'Corrective')),

    issue_description TEXT,
    request_date DATE NOT NULL DEFAULT CURRENT_DATE,

    assigned_technician UUID REFERENCES users(id),
    vendor_id UUID REFERENCES vendors(id),

    scheduled_date DATE,
    completion_date DATE,

    maintenance_cost NUMERIC(12,2) DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'In Progress', 'Completed')),

    service_report VARCHAR(500),

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Asset Warranty Tracking

CREATE TABLE IF NOT EXISTS asset_warranties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),

    warranty_provider VARCHAR(200),
    warranty_start_date DATE,
    warranty_end_date DATE NOT NULL,
    warranty_terms TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'Active',

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Service Contract Tracking

CREATE TABLE IF NOT EXISTS service_contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    vendor_id UUID REFERENCES vendors(id),

    contract_reference VARCHAR(100) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    contract_cost NUMERIC(12,2) DEFAULT 0,
    service_details TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'Active',

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);