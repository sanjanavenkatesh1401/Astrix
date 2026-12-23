-- M08: Asset Risk Management

CREATE TABLE IF NOT EXISTS asset_risks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    risk_description TEXT NOT NULL,
    likelihood INTEGER NOT NULL
        CHECK (likelihood BETWEEN 1 AND 5),
    impact INTEGER NOT NULL
        CHECK (impact BETWEEN 1 AND 5),
    risk_score INTEGER GENERATED ALWAYS AS
        (likelihood * impact) STORED,
    treatment_reference TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'Open',
    identified_by UUID REFERENCES users(id),
    review_due_date DATE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Map assets to security framework controls

CREATE TABLE IF NOT EXISTS asset_control_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    framework VARCHAR(100) NOT NULL,
    control_reference VARCHAR(150) NOT NULL,
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, asset_id, framework, control_reference)
);