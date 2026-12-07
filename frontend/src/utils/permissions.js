// Frontend permission mirror of backend/src/config/rbac.js.
// This only hides UI affordances; the backend enforces every permission
// independently on each route.

export const ROLES = ['OWNER', 'MANAGER', 'CASHIER', 'INVENTORY_MANAGER'];

const ROLE_PERMISSIONS = {
  OWNER: ['*'],
  MANAGER: [
    'products:read', 'products:write', 'products:delete',
    'sales:read', 'sales:write', 'sales:payment', 'sales:cancel', 'sales:refund',
    'customers:read', 'customers:write', 'customers:delete',
    'expenses:read', 'expenses:write', 'expenses:delete',
    'inventory:read', 'inventory:write',
    'reports:read',
    'ai:use',
    'settings:self',
  ],
  CASHIER: [
    'products:read',
    'sales:read', 'sales:write', 'sales:payment',
    'customers:read', 'customers:write',
    'inventory:read',
    'settings:self',
  ],
  INVENTORY_MANAGER: [
    'products:read', 'products:write', 'products:delete',
    'sales:read',
    'customers:read',
    'inventory:read', 'inventory:write',
    'reports:read',
    'settings:self',
  ],
};

export function hasPermission(role, requiredPermission) {
  const permissions = ROLE_PERMISSIONS[role] || [];
  if (permissions.includes('*')) return true;

  const resource = String(requiredPermission).split(':')[0];
  return permissions.some(
    (permission) =>
      permission === requiredPermission || permission === `${resource}:*`
  );
}

// Which page keys each role may open. Every user gets the dashboard.
const PAGE_PERMISSIONS = {
  dashboard: null,
  sales: 'sales:read',
  products: 'products:read',
  inventory: 'inventory:read',
  customers: 'customers:read',
  expenses: 'expenses:read',
  reports: 'reports:read',
  aiAssistant: 'ai:use',
  employees: 'employees:manage',
  // Every employee can open settings to edit their own profile;
  // business fields render read-only for non-owners (handled in SettingsPage).
  settings: 'settings:self',
  help: null,
};

export function canAccessPage(role, page) {
  const required = PAGE_PERMISSIONS[page];
  if (required === null || required === undefined) return true;
  return hasPermission(role, required);
}

// Choose a sensible landing page when the active page is not permitted.
export function getDefaultPage(role) {
  return 'dashboard';
}
