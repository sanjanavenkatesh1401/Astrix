
-- M12: Asset Return and Employee Exit

-- 1. Employee Exit Records
CREATE TABLE IF NOT EXISTS employee_exit_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    exit_reference VARCHAR(100) NOT NULL,
    employee_id UUID NOT NULL REFERENCES users(id),
    last_working_date DATE NOT NULL,
    clearance_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (clearance_status IN ('Pending', 'Completed', 'Escalated')),
    pending_items TEXT,
    hrms_reference VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id),

    UNIQUE (tenant_id, exit_reference)
);

-- 2. Asset Returns
CREATE TABLE IF NOT EXISTS asset_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    exit_record_id UUID NOT NULL REFERENCES employee_exit_records(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    employee_id UUID NOT NULL REFERENCES users(id),
    asset_condition TEXT,
    accessories_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (accessories_status IN ('Returned', 'Pending')),
    return_date DATE,
    verified_by UUID REFERENCES users(id),
    return_status VARCHAR(30) NOT NULL DEFAULT 'Pending Return'
        CHECK (return_status IN (
            'Pending Return',
            'Returned',
            'Returned - Pending Inspection'
        )),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id)
);

-- Indexes for faster searches
CREATE INDEX IF NOT EXISTS idx_employee_exit_tenant
ON employee_exit_records(tenant_id);

CREATE INDEX IF NOT EXISTS idx_employee_exit_employee
ON employee_exit_records(employee_id);

CREATE INDEX IF NOT EXISTS idx_asset_returns_tenant
ON asset_returns(tenant_id);

CREATE INDEX IF NOT EXISTS idx_asset_returns_asset
ON asset_returns(asset_id);

CREATE INDEX IF NOT EXISTS idx_asset_returns_exit
ON asset_returns(exit_record_id);
