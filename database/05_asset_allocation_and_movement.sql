-- M06: Asset Allocation and Handover

CREATE TABLE IF NOT EXISTS asset_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    employee_id UUID NOT NULL REFERENCES users(id),
    department_id UUID REFERENCES departments(id),
    allocation_number VARCHAR(50) NOT NULL,
    allocation_date DATE NOT NULL,
    expected_return_date DATE,
    condition_at_allocation TEXT,
    accessories_issued TEXT,
    allocation_remarks TEXT,
    approved_by UUID REFERENCES users(id),
    employee_acknowledgement BOOLEAN NOT NULL DEFAULT FALSE,
    acknowledgement_date TIMESTAMP,
    handover_document_key TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, allocation_number)
);

-- M07: Asset Movement and Transfer

CREATE TABLE IF NOT EXISTS asset_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    movement_request_number VARCHAR(50) NOT NULL,
    current_employee_id UUID REFERENCES users(id),
    current_location_id UUID REFERENCES locations(id),
    destination_employee_id UUID REFERENCES users(id),
    destination_location_id UUID REFERENCES locations(id),
    movement_type VARCHAR(30) NOT NULL
        CHECK (movement_type IN ('Permanent', 'Temporary')),
    movement_reason TEXT NOT NULL,
    requested_date DATE NOT NULL,
    approval_instance_id UUID REFERENCES approval_instances(id),
    status VARCHAR(30) NOT NULL DEFAULT 'Pending',
    actual_movement_date TIMESTAMP,
    confirmed_by UUID REFERENCES users(id),
    confirmation_details TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, movement_request_number)
);