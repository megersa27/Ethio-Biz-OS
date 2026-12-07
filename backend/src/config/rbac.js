// Role-Based Access Control (RBAC) configuration.
//
// A permission is a "<resource>:<action>" string. A role may hold the
// wildcard "<resource>:*" to cover every action on that resource, and the
// OWNER role holds the global "*" wildcard.
//
// The frontend mirrors this matrix in frontend/src/utils/permissions.js
// purely to hide UI affordances; the backend matrix here is the source of
// truth and is enforced independently on every route.

const ROLES = ["OWNER", "MANAGER", "CASHIER", "INVENTORY_MANAGER"];

// Roles that an owner may assign when creating or editing employee
// accounts. OWNER is deliberately excluded: there is exactly one owner per
// business, created at registration.
const ASSIGNABLE_ROLES = ["MANAGER", "CASHIER", "INVENTORY_MANAGER"];

const ROLE_PERMISSIONS = {
  OWNER: ["*"],

  MANAGER: [
    "products:read",
    "products:write",
    "products:delete",
    "sales:read",
    "sales:write",
    "sales:payment",
    "sales:cancel",
    "sales:refund",
    "customers:read",
    "customers:write",
    "customers:delete",
    "expenses:read",
    "expenses:write",
    "expenses:delete",
    "inventory:read",
    "inventory:write",
    "reports:read",
    "ai:use",
    // Employees may edit their own profile, but not business-level
    // settings (the settings service enforces that split).
    "settings:self",
  ],

  CASHIER: [
    "products:read",
    "sales:read",
    "sales:write",
    "sales:payment",
    "customers:read",
    "customers:write",
    "inventory:read",
    "settings:self",
  ],

  INVENTORY_MANAGER: [
    "products:read",
    "products:write",
    "products:delete",
    "sales:read",
    "customers:read",
    "inventory:read",
    "inventory:write",
    "reports:read",
    "settings:self",
  ],
};

// Permissions that exist implicitly because a role holds a resource
// wildcard (for example "inventory:*").
function expandRolePermissions(role) {
  const permissions = ROLE_PERMISSIONS[role] || [];

  if (permissions.includes("*")) return ["*"];

  const expanded = new Set(permissions);

  for (const permission of permissions) {
    if (permission.endsWith(":*")) {
      const resource = permission.slice(0, -2);
      expanded.add(`${resource}:read`);
      expanded.add(`${resource}:write`);
      expanded.add(`${resource}:delete`);
    }
  }

  return [...expanded];
}

// Does the given role hold the required permission?
function hasPermission(role, requiredPermission) {
  if (!ROLES.includes(role)) return false;

  const permissions = ROLE_PERMISSIONS[role] || [];

  if (permissions.includes("*")) return true;

  const [resource, action] = String(requiredPermission).split(":");

  return permissions.some((permission) => {
    if (permission === requiredPermission) return true;

    // A resource wildcard ("inventory:*") covers any action.
    return permission === `${resource}:*`;
  });
}

module.exports = {
  ROLES,
  ASSIGNABLE_ROLES,
  ROLE_PERMISSIONS,
  hasPermission,
  expandRolePermissions,
};
