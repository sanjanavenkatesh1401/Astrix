
-- M14: Integrations and Asset Discovery

-- 1. Integration Configurations
CREATE TABLE IF NOT EXISTS integration_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    provider VARCHAR(100) NOT NULL
        CHECK (provider IN (
            'HRMS',
            'Microsoft Entra ID',
            'Microsoft Intune',
            'Microsoft Defender for Endpoint',
            'Other Endpoint Management',
            'Email'
        )),
    connection_status VARCHAR(20) NOT NULL DEFAULT 'Disconnected'
        CHECK (connection_status IN (
            'Connected',
            'Disconnected',
            'Error',
            'Disabled'
        )),
    configuration_reference TEXT,
    api_permissions JSONB,
    last_successful_sync TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id)
);

-- 2. Integration Synchronization Logs
CREATE TABLE IF NOT EXISTS integration_sync_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    integration_id UUID NOT NULL REFERENCES integration_configs(id),
    sync_type VARCHAR(20) NOT NULL
        CHECK (sync_type IN (
            'Initial',
            'Incremental',
            'Manual'
        )),
    started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(20) NOT NULL DEFAULT 'Running'
        CHECK (status IN (
            'Running',
            'Success',
            'Failed',
            'Partial'
        )),
    records_processed INTEGER NOT NULL DEFAULT 0,
    records_failed INTEGER NOT NULL DEFAULT 0,
    error_details TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. External Asset Records
CREATE TABLE IF NOT EXISTS external_asset_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    provider VARCHAR(100) NOT NULL,
    external_id VARCHAR(255) NOT NULL,
    asset_id UUID REFERENCES assets(id),
    device_name VARCHAR(255),
    serial_number VARCHAR(255),
    manufacturer VARCHAR(255),
    model VARCHAR(255),
    operating_system VARCHAR(150),
    os_version VARCHAR(100),
    compliance_status VARCHAR(100),
    assigned_primary_user VARCHAR(255),
    ownership_type VARCHAR(100),
    enrollment_status VARCHAR(100),
    external_data JSONB,
    reconciliation_status VARCHAR(30) NOT NULL DEFAULT 'Pending'
        CHECK (reconciliation_status IN (
            'Pending',
            'Matched',
            'Unmatched',
            'Duplicate',
            'Reviewed'
        )),
    last_synced_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (tenant_id, provider, external_id)
);

-- Indexes for faster searches
CREATE INDEX IF NOT EXISTS idx_integration_configs_tenant
ON integration_configs(tenant_id);

CREATE INDEX IF NOT EXISTS idx_integration_sync_logs_integration
ON integration_sync_logs(integration_id);

CREATE INDEX IF NOT EXISTS idx_integration_sync_logs_status
ON integration_sync_logs(status);

CREATE INDEX IF NOT EXISTS idx_external_asset_records_tenant
ON external_asset_records(tenant_id);

CREATE INDEX IF NOT EXISTS idx_external_asset_records_asset
ON external_asset_records(asset_id);

CREATE INDEX IF NOT EXISTS idx_external_asset_records_reconciliation
ON external_asset_records(reconciliation_status);
