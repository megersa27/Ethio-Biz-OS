const test = require("node:test");
const assert = require("node:assert/strict");

const { hasPermission, ROLES } = require("../src/config/rbac");

// Helper: assert all items in a list have the given permission.
function assertHas(roles, permission) {
  for (const role of roles) {
    assert.ok(
      hasPermission(role, permission),
      `${role} should have ${permission}`
    );
  }
}

// Helper: assert none of the items have the given permission.
function assertLacks(roles, permission) {
  for (const role of roles) {
    assert.ok(
      !hasPermission(role, permission),
      `${role} should NOT have ${permission}`
    );
  }
}

test("OWNER has every permission", () => {
  const checked = [
    "products:read", "products:write", "products:delete",
    "sales:read", "sales:write", "sales:cancel", "sales:refund",
    "expenses:delete",
    "inventory:read", "inventory:write",
    "reports:read",
    "ai:use",
    "employees:manage",
    "settings:manage",
  ];

  for (const permission of checked) {
    assert.ok(hasPermission("OWNER", permission), `OWNER should have ${permission}`);
  }
});

test("MANAGER can read and write most resources", () => {
  assertHas(["MANAGER"], "products:read");
  assertHas(["MANAGER"], "products:write");
  assertHas(["MANAGER"], "products:delete");
  assertHas(["MANAGER"], "sales:read");
  assertHas(["MANAGER"], "sales:write");
  assertHas(["MANAGER"], "sales:cancel");
  assertHas(["MANAGER"], "sales:refund");
  assertHas(["MANAGER"], "expenses:read");
  assertHas(["MANAGER"], "expenses:write");
  assertHas(["MANAGER"], "expenses:delete");
  assertHas(["MANAGER"], "customers:read");
  assertHas(["MANAGER"], "customers:write");
  assertHas(["MANAGER"], "customers:delete");
  assertHas(["MANAGER"], "inventory:read");
  assertHas(["MANAGER"], "inventory:write");
  assertHas(["MANAGER"], "reports:read");
  assertHas(["MANAGER"], "ai:use");
});

test("MANAGER cannot manage employees or business settings", () => {
  assertLacks(["MANAGER"], "employees:manage");
  assertLacks(["MANAGER"], "settings:manage");
});

test("CASHIER can record sales and view products", () => {
  assertHas(["CASHIER"], "sales:read");
  assertHas(["CASHIER"], "sales:write");
  assertHas(["CASHIER"], "sales:payment");
  assertHas(["CASHIER"], "products:read");
  assertHas(["CASHIER"], "customers:read");
  assertHas(["CASHIER"], "customers:write");
  assertHas(["CASHIER"], "inventory:read");
});

test("CASHIER cannot access restricted operations", () => {
  assertLacks(["CASHIER"], "products:write");
  assertLacks(["CASHIER"], "products:delete");
  assertLacks(["CASHIER"], "sales:cancel");
  assertLacks(["CASHIER"], "sales:refund");
  assertLacks(["CASHIER"], "expenses:read");
  assertLacks(["CASHIER"], "reports:read");
  assertLacks(["CASHIER"], "ai:use");
  assertLacks(["CASHIER"], "settings:manage");
});

test("INVENTORY_MANAGER can manage products and inventory", () => {
  assertHas(["INVENTORY_MANAGER"], "products:read");
  assertHas(["INVENTORY_MANAGER"], "products:write");
  assertHas(["INVENTORY_MANAGER"], "products:delete");
  assertHas(["INVENTORY_MANAGER"], "inventory:read");
  assertHas(["INVENTORY_MANAGER"], "inventory:write");
  assertHas(["INVENTORY_MANAGER"], "reports:read");
});

test("INVENTORY_MANAGER cannot access financial or sales operations", () => {
  assertLacks(["INVENTORY_MANAGER"], "sales:write");
  assertLacks(["INVENTORY_MANAGER"], "sales:cancel");
  assertLacks(["INVENTORY_MANAGER"], "expenses:write");
  assertLacks(["INVENTORY_MANAGER"], "ai:use");
  assertLacks(["INVENTORY_MANAGER"], "settings:manage");
});

test("unknown roles are denied all permissions", () => {
  assertLacks(["UNKNOWN_ROLE", "STAFF", "admin"], "products:read");
  assertLacks(["UNKNOWN_ROLE", "STAFF", "admin"], "sales:write");
  assertLacks(["UNKNOWN_ROLE", "STAFF", "admin"], "settings:manage");
});

test("all ROLES export entries are valid", () => {
  const known = new Set(["OWNER", "MANAGER", "CASHIER", "INVENTORY_MANAGER"]);
  for (const role of ROLES) {
    assert.ok(known.has(role), `Unexpected role in ROLES: ${role}`);
  }
  assert.strictEqual(ROLES.length, 4);
});
