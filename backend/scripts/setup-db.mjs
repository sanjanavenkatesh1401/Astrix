// Run database scripts and seed the demo organization.
// Usage: node scripts/setup-db.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Client } = pg;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sqlDir = join(root, 'database');

const host = process.env.DB_HOST || '127.0.0.1';
const port = Number(process.env.DB_PORT || 5432);
const user = process.env.DB_USER || 'postgres';
const password = process.env.DB_PASSWORD || 'postgres';
const database = process.env.DB_NAME || 'astrix';

async function ensureDatabase() {
  const client = new Client({ host, port, user, password, database: 'postgres' });
  await client.connect();
  const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (exists.rowCount === 0) {
    await client.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
    console.log(`Created database ${database}`);
  }
  await client.end();
}

async function runSqlScripts() {
  const client = new Client({ host, port, user, password, database });
  await client.connect();
  const files = readdirSync(sqlDir)
    .filter((f) => f.endsWith('.sql') && f !== '14_database_audit.sql')
    .sort();

  for (const file of files) {
    const sql = readFileSync(join(sqlDir, file), 'utf8');
    try {
      await client.query(sql);
      console.log(`Applied ${file}`);
    } catch (error) {
      console.error(`Failed ${file}:`, error.message);
      await client.end();
      process.exit(1);
    }
  }
  await client.end();
}

const ALL_PERMISSIONS = [
  'dashboard.read',
  'assets.read', 'assets.create', 'assets.update', 'assets.delete',
  'assignments.read', 'assignments.create', 'assignments.return', 'assignments.transfer',
  'master_data.read', 'master_data.create', 'master_data.update', 'master_data.delete',
  'users.read', 'users.create', 'users.update',
  'roles.read', 'roles.create', 'roles.update',
  'subscriptions.read', 'subscriptions.update',
  'maintenance.read', 'maintenance.create', 'maintenance.update',
  'warranties.read', 'warranties.create', 'warranties.update',
  'notifications.read', 'audit_logs.read',
];

const ROLE_DEFINITIONS = [
  {
    name: 'Organization Admin',
    description: 'Manages the organization\'s users, assets, settings and workflows.',
    permissions: ALL_PERMISSIONS,
  },
  {
    name: 'Asset Manager',
    description: 'Manages company assets, asset allocation, transfers and asset records.',
    permissions: [
      'dashboard.read', 'assets.read', 'assets.create', 'assets.update', 'assets.delete',
      'assignments.read', 'assignments.create', 'assignments.return', 'assignments.transfer',
      'master_data.read', 'master_data.create', 'master_data.update',
      'maintenance.read', 'maintenance.create', 'maintenance.update',
      'warranties.read', 'warranties.create', 'warranties.update',
      'users.read', 'notifications.read',
    ],
  },
  {
    name: 'Maintenance Technician',
    description: 'Handles maintenance requests and warranty-related responsibilities.',
    permissions: [
      'dashboard.read', 'assets.read', 'master_data.read',
      'maintenance.read', 'maintenance.create', 'maintenance.update',
      'warranties.read', 'warranties.create', 'warranties.update',
      'notifications.read',
    ],
  },
  {
    name: 'Department User',
    description: 'Uses assigned company assets and raises maintenance requests.',
    permissions: [
      'dashboard.read', 'assignments.read',
      'maintenance.read', 'maintenance.create', 'notifications.read',
    ],
  },
  {
    name: 'Auditor',
    description: 'Reviews authorized organizational records and logs with read-only access.',
    permissions: [
      'dashboard.read', 'assets.read', 'assignments.read', 'master_data.read',
      'maintenance.read', 'warranties.read', 'subscriptions.read',
      'audit_logs.read', 'notifications.read',
    ],
  },
];

const SEED_USERS = [
  { employeeId: 'EMP-001', name: 'Aarav Admin', email: 'admin@astrix.local', password: 'Admin@123', role: 'Organization Admin', department: 'IT', designation: 'System Administrator' },
  { employeeId: 'EMP-002', name: 'Priya Manager', email: 'priya.manager@astrix.local', password: 'User@123', role: 'Asset Manager', department: 'IT', designation: 'Asset Manager' },
  { employeeId: 'EMP-003', name: 'Arjun Technician', email: 'arjun.tech@astrix.local', password: 'User@123', role: 'Maintenance Technician', department: 'IT', designation: 'Maintenance Engineer' },
  { employeeId: 'EMP-004', name: 'Neha Employee', email: 'neha.employee@astrix.local', password: 'User@123', role: 'Department User', department: 'IT', designation: 'IT Support Executive' },
  { employeeId: 'EMP-005', name: 'Vikram Auditor', email: 'vikram.auditor@astrix.local', password: 'User@123', role: 'Auditor', department: 'Finance', designation: 'Internal Auditor' },
];

async function seed() {
  const client = new Client({ host, port, user, password, database });
  await client.connect();
  try {
    const existing = await client.query("SELECT id FROM tenants WHERE tenant_code = 'ASTRIX'");
    if (existing.rowCount > 0) {
      console.log('Seed data already present for ASTRIX. Skipping seed.');
      return;
    }

    await client.query('BEGIN');

    const permRows = await client.query('SELECT id, permission_code FROM permissions');
    const permByCode = new Map(permRows.rows.map((r) => [r.permission_code, r.id]));

    const plan = await client.query("SELECT id FROM subscription_plans WHERE plan_name = 'Professional'");
    const proPlanId = plan.rows[0].id;

    const tenant = await client.query(
      `INSERT INTO tenants (tenant_code, organization_name, industry, country, timezone, currency, status, plan_id)
       VALUES ('ASTRIX', 'Astrix Demo Organization', 'Information Technology', 'India', 'Asia/Kolkata', 'INR', 'active', $1)
       RETURNING id`,
      [proPlanId],
    );
    const tenantId = tenant.rows[0].id;

    await client.query(
      `INSERT INTO tenant_subscriptions (tenant_id, plan_id, start_date, end_date, status)
       VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + INTERVAL '365 days', 'active')`,
      [tenantId, proPlanId],
    );

    // Departments
    const deptIds = {};
    for (const [code, name] of [['IT', 'Information Technology'], ['FIN', 'Finance'], ['OPS', 'Operations']]) {
      const d = await client.query(
        `INSERT INTO departments (tenant_id, department_code, name) VALUES ($1, $2, $3) RETURNING id`,
        [tenantId, code, name],
      );
      deptIds[code] = d.rows[0].id;
    }

    // Locations
    const locIds = {};
    for (const [code, name, address] of [
      ['HQ', 'Head Office', 'Mumbai, India'],
      ['WH', 'Central Warehouse', 'Pune, India'],
      ['BR', 'Branch Office', 'Bengaluru, India'],
    ]) {
      const l = await client.query(
        `INSERT INTO locations (tenant_id, location_code, name, country) VALUES ($1, $2, $3, 'India') RETURNING id`,
        [tenantId, code, name],
      );
      locIds[code] = l.rows[0].id;
    }

    // Categories
    const catIds = {};
    for (const name of ['Laptop', 'Monitor', 'Furniture', 'Network Equipment']) {
      const c = await client.query(
        `INSERT INTO asset_categories (tenant_id, category_name) VALUES ($1, $2) RETURNING id`,
        [tenantId, name],
      );
      catIds[name] = c.rows[0].id;
    }

    // Roles
    const roleIds = {};
    for (const def of ROLE_DEFINITIONS) {
      const r = await client.query(
        `INSERT INTO roles (tenant_id, role_name, description) VALUES ($1, $2, $3) RETURNING id`,
        [tenantId, def.name, def.description],
      );
      roleIds[def.name] = r.rows[0].id;
      for (const code of def.permissions) {
        await client.query(
          `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [r.rows[0].id, permByCode.get(code)],
        );
      }
    }

    // Users
    for (const u of SEED_USERS) {
      const hash = await bcrypt.hash(u.password, 10);
      const res = await client.query(
        `INSERT INTO users (tenant_id, employee_id, name, email, department_id, location_id, status, password_hash, designation)
         VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8) RETURNING id`,
        [tenantId, u.employeeId, u.name, u.email, deptIds[u.department], locIds.HQ, hash, u.designation],
      );
      await client.query(
        `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)`,
        [res.rows[0].id, roleIds[u.role]],
      );
    }

    // Sample assets
    const sampleAssets = [
      ['AST-000001', 'Dell Latitude 5540', 'Laptop', 'DL5540-001', 'Dell', 'Latitude 5540', 85000],
      ['AST-000002', 'HP 24" Monitor', 'Monitor', 'HP24-002', 'HP', 'E24 G5', 15000],
      ['AST-000003', 'Cisco Switch 24-Port', 'Network Equipment', 'CS24-003', 'Cisco', 'Catalyst 1000', 42000],
    ];
    for (const [code, name, cat, serial, brand, model, cost] of sampleAssets) {
      await client.query(
        `INSERT INTO assets (tenant_id, asset_code, asset_name, category_id, serial_number, brand_id, model, purchase_date, purchase_cost, currency, status)
         VALUES ($1, $2, $3, $4, $5, NULL, $6, CURRENT_DATE - INTERVAL '180 days', $7, 'INR', 'available')`,
        [tenantId, code, name, catIds[cat], serial, model, cost],
      );
    }
    await client.query(
      `INSERT INTO code_counters (tenant_id, counter_key, last_value) VALUES ($1, 'asset', 3)`,
      [tenantId],
    );

    await client.query('COMMIT');
    console.log('Seed complete. Organization code: ASTRIX');
    console.log('Admin login: admin@astrix.local / Admin@123');
    console.log('Regular users (password User@123): priya.manager@astrix.local, arjun.tech@astrix.local, neha.employee@astrix.local, vikram.auditor@astrix.local');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

console.log('Checking database existence...');
await ensureDatabase();
await runSqlScripts();
await seed();
console.log('Database setup finished.');
