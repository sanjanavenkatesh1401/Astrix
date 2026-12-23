-- M10: Software and License Management

-- 1. Software Inventory

CREATE TABLE IF NOT EXISTS software_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    software_name VARCHAR(200) NOT NULL,
    publisher VARCHAR(200),
    version VARCHAR(100),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Software License Register

CREATE TABLE IF NOT EXISTS software_licenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    software_id UUID NOT NULL REFERENCES software_products(id),
    license_type VARCHAR(100),
    license_key_reference VARCHAR(500),
    purchased_quantity INTEGER NOT NULL DEFAULT 0,
    expiry_date DATE,
    purchase_date DATE,
    renewal_date DATE,
    vendor_id UUID REFERENCES vendors(id),
    cost NUMERIC(12,2) DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Software License Allocations

CREATE TABLE IF NOT EXISTS software_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    license_id UUID NOT NULL REFERENCES software_licenses(id),
    user_id UUID REFERENCES users(id),
    device_asset_id UUID REFERENCES assets(id),
    allocation_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Software Discovery Records

CREATE TABLE IF NOT EXISTS software_discoveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    software_id UUID NOT NULL REFERENCES software_products(id),
    device_asset_id UUID NOT NULL REFERENCES assets(id),
    discovered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    source VARCHAR(150),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);