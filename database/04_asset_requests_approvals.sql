-- M05: Asset Request and Approval

CREATE TABLE IF NOT EXISTS asset_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    request_number VARCHAR(50) NOT NULL,
    requester_id UUID NOT NULL REFERENCES users(id),
    department_id UUID REFERENCES departments(id),
    request_type VARCHAR(30) NOT NULL
        CHECK (request_type IN ('New', 'Replacement', 'Additional')),
    asset_category_id UUID REFERENCES asset_categories(id),
    required_specifications TEXT,
    business_justification TEXT NOT NULL,
    required_date DATE,
    estimated_budget NUMERIC(15,2),
    status VARCHAR(30) NOT NULL DEFAULT 'Draft',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, request_number)
);

-- Configurable approval workflows

CREATE TABLE IF NOT EXISTS approval_workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    workflow_name VARCHAR(150) NOT NULL,
    module_name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Individual approval levels within a workflow

CREATE TABLE IF NOT EXISTS approval_workflow_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id UUID NOT NULL REFERENCES approval_workflows(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL,
    approver_role_id UUID REFERENCES roles(id),
    approver_user_id UUID REFERENCES users(id),
    approval_type VARCHAR(20) NOT NULL DEFAULT 'Sequential',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (workflow_id, step_number)
);

-- Approval process started for a request

CREATE TABLE IF NOT EXISTS approval_instances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    request_id UUID NOT NULL REFERENCES asset_requests(id),
    workflow_id UUID NOT NULL REFERENCES approval_workflows(id),
    current_step INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'Pending',
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP
);

-- History of approval decisions

CREATE TABLE IF NOT EXISTS approval_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    approval_instance_id UUID NOT NULL
        REFERENCES approval_instances(id),
    step_number INTEGER NOT NULL,
    approver_id UUID REFERENCES users(id),
    action VARCHAR(30) NOT NULL
        CHECK (action IN ('Approved', 'Rejected', 'Clarification', 'Delegated')),
    comments TEXT,
    delegated_to UUID REFERENCES users(id),
    action_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);