
-- ASTRIX
-- M04: Asset Registration and Inventory

-- 1. Main asset register
CREATE TABLE IF NOT EXISTS assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_code VARCHAR(100) NOT NULL,
    asset_name VARCHAR(200) NOT NULL,
    asset_tag VARCHAR(100),
    category_id UUID REFERENCES asset_categories(id),
    subcategory_id UUID REFERENCES asset_subcategories(id),
    serial_number VARCHAR(150),
    manufacturer_id UUID REFERENCES manufacturers(id),
    brand_id UUID REFERENCES brands(id),
    vendor_id UUID REFERENCES vendors(id),
    model VARCHAR(150),
    description TEXT,
    purchase_date DATE,
    purchase_cost NUMERIC(15,2),
    currency VARCHAR(10),
    status VARCHAR(50) DEFAULT 'available',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, asset_code)
);

-- 2. Asset specifications
CREATE TABLE IF NOT EXISTS asset_specifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    specification_key VARCHAR(150) NOT NULL,
    specification_value TEXT
);

-- 3. Asset financial details
CREATE TABLE IF NOT EXISTS asset_financials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    useful_life INTEGER,
    depreciation_method VARCHAR(100),
    residual_value NUMERIC(15,2)
);

-- 4. Asset ownership history
CREATE TABLE IF NOT EXISTS asset_owners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    owner_user_id UUID REFERENCES users(id),
    effective_from DATE,
    effective_to DATE
);

-- 5. Asset classification
CREATE TABLE IF NOT EXISTS asset_classifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    classification_level VARCHAR(100),
    criticality VARCHAR(100),
    confidentiality VARCHAR(100),
    integrity VARCHAR(100),
    availability VARCHAR(100)
);

-- 6. Asset location history
CREATE TABLE IF NOT EXISTS asset_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    location_id UUID REFERENCES locations(id),
    effective_from DATE,
    effective_to DATE
);

-- 7. Asset tags
CREATE TABLE IF NOT EXISTS asset_tags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    tag_type VARCHAR(100),
    tag_value VARCHAR(255)
);

-- 8. Asset relationships
CREATE TABLE IF NOT EXISTS asset_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    source_asset_id UUID NOT NULL REFERENCES assets(id),
    target_asset_id UUID NOT NULL REFERENCES assets(id),
    relationship_type VARCHAR(100)
);

-- 9. Asset documents
CREATE TABLE IF NOT EXISTS asset_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    asset_id UUID NOT NULL REFERENCES assets(id),
    document_type VARCHAR(100),
    storage_key TEXT NOT NULL,
    uploaded_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
