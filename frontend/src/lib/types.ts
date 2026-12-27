export interface AuthUser {
  id: string;
  name: string;
  email: string;
  tenantId: string;
  tenantCode: string;
  organizationName: string;
  roles: string[];
  permissions: string[];
  departmentId?: string | null;
  departmentName?: string | null;
  designation?: string | null;
  locationId?: string | null;
}

export interface RoleRef {
  id: string;
  role_name: string;
}

export interface User {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  username?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  profile_photo?: string | null;
  gender?: string | null;
  employee_type?: string | null;
  employment_status?: string | null;
  joining_date?: string | null;
  reporting_manager_id?: string | null;
  reporting_manager_name?: string | null;
  must_change_password?: boolean;
  account_expiry_date?: string | null;
  department_id: string | null;
  department_name?: string | null;
  location_id: string | null;
  location_name?: string | null;
  status: string;
  designation?: string | null;
  last_login_at?: string | null;
  roles: RoleRef[];
  assignedAssets?: UserAssetAssignment[];
  allocationHistory?: UserAssetAssignment[];
  returnStatus?: {
    activeCount: number;
    returnedCount: number;
    lastReturnedDate: string | null;
    hasActiveAssets: boolean;
  };
}

export interface UserAssetAssignment {
  id: string;
  allocation_number: string;
  allocation_date: string;
  expected_return_date?: string | null;
  status: string;
  returned_date?: string | null;
  return_condition?: string | null;
  asset_id: string;
  asset_code?: string;
  asset_name?: string;
  asset_status?: string;
  category_name?: string | null;
}

export interface PersonAccess {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  department_id: string | null;
  department_name?: string | null;
  designation?: string | null;
  status: string;
  roles: { id: string; role_name: string; description?: string | null }[];
  permissions: string[];
}

export interface Permission {
  id: string;
  permission_code: string;
  module: string;
  action: string;
}

export interface Role {
  id: string;
  role_name: string;
  description?: string | null;
  scope?: string;
  permissions: Permission[];
}

export interface Department {
  id: string;
  department_code: string;
  name: string;
  status: string;
  user_count?: number;
}

export interface LocationItem {
  id: string;
  location_code: string;
  name: string;
  address?: string | null;
  country?: string | null;
  status: string;
  user_count?: number;
}

export interface Category {
  id: string;
  category_name: string;
  description?: string | null;
  status: string;
  asset_count?: number;
}

export interface Asset {
  id: string;
  asset_code: string;
  asset_name: string;
  asset_tag?: string | null;
  category_id: string | null;
  category_name?: string | null;
  serial_number?: string | null;
  model?: string | null;
  description?: string | null;
  purchase_date?: string | null;
  purchase_cost?: number | string | null;
  currency?: string | null;
  status: string;
  created_at?: string;
  active_assignment_id?: string | null;
  assigned_to_id?: string | null;
  assigned_to_name?: string | null;
  assigned_to_email?: string | null;
  allocation_number?: string | null;
  assigned_department_id?: string | null;
  assigned_department_name?: string | null;
  allocation_date?: string | null;
  expected_return_date?: string | null;
  assignmentHistory?: Assignment[];
  maintenanceRecords?: Maintenance[];
  warranties?: Warranty[];
}

export interface Assignment {
  id: string;
  allocation_number: string;
  allocation_date: string;
  expected_return_date?: string | null;
  condition_at_allocation?: string | null;
  accessories_issued?: string | null;
  allocation_remarks?: string | null;
  status: string;
  returned_date?: string | null;
  return_condition?: string | null;
  return_remarks?: string | null;
  asset_id: string;
  asset_code?: string;
  asset_name?: string;
  asset_status?: string;
  employee_id: string;
  employee_name?: string;
  employee_email?: string;
  department_id?: string | null;
  department_name?: string | null;
  transferred_from_assignment_id?: string | null;
}

export interface Maintenance {
  id: string;
  asset_id: string;
  asset_code?: string;
  asset_name?: string;
  maintenance_type: string;
  issue_description: string;
  request_date?: string;
  assigned_technician?: string | null;
  technician_name?: string | null;
  scheduled_date?: string | null;
  completion_date?: string | null;
  maintenance_cost?: number | string;
  status: string;
  service_report?: string | null;
  created_at?: string;
}

export interface Warranty {
  id: string;
  asset_id: string;
  asset_code?: string;
  asset_name?: string;
  warranty_provider?: string | null;
  warranty_start_date?: string | null;
  warranty_end_date: string;
  warranty_terms?: string | null;
  status: string;
  days_remaining?: number;
}

export interface NotificationItem {
  id: string;
  notification_type: string;
  message: string;
  status: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  module: string;
  action: string;
  record_id?: string | null;
  old_values?: any;
  new_values?: any;
  timestamp: string;
  user_id?: string | null;
  user_name?: string | null;
  user_email?: string | null;
}

export interface Plan {
  id: string;
  plan_name: string;
  asset_limit: number | null;
  user_limit: number | null;
  storage_limit: number | null;
  features?: Record<string, any>;
}

export interface TenantSubscription {
  id: string;
  plan_id: string;
  plan_name: string;
  asset_limit: number | null;
  user_limit: number | null;
  storage_limit: number | null;
  features?: Record<string, any>;
  start_date: string | null;
  end_date: string | null;
  status: string;
}
