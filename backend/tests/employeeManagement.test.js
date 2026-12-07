require("dotenv").config();

const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const app = require("../src/app");
const connectDB = require("../src/config/database");
const Business = require("../src/models/Business");
const User = require("../src/models/User");

test("employee management and role-based access are enforced end to end", async (t) => {
  await connectDB();

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const businessIds = [];
  const userIds = [];

  t.after(async () => {
    try {
      if (userIds.length) {
        await User.deleteMany({ _id: { $in: userIds } });
      }
      if (businessIds.length) {
        await Business.deleteMany({ _id: { $in: businessIds } });
      }
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await mongoose.disconnect();
    }
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(path, options = {}) {
    const headers = { "Content-Type": "application/json" };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;

    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });

    let body = null;
    try {
      body = await response.json();
    } catch {
      // ignore
    }

    return { status: response.status, body };
  }

  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  async function registerBusiness(label) {
    const result = await request("/api/auth/register", {
      method: "POST",
      body: {
        businessName: `RBAC Business ${label} ${uniqueId}`,
        ownerName: `RBAC Owner ${label}`,
        email: `rbac-${label.toLowerCase()}-${uniqueId}@example.com`,
        password: `Rbac-${label}-2026!`,
      },
    });

    assert.equal(result.status, 201, `Registration failed: ${result.body.message}`);

    businessIds.push(result.body.data.business.id);
    userIds.push(result.body.data.user.id);
    return result.body.data;
  }

  async function login(identifier, password) {
    const result = await request("/api/auth/login", {
      method: "POST",
      body: { identifier, password },
    });
    assert.equal(result.status, 200, `Login failed: ${result.body.message}`);
    return result.body.data;
  }

  // ----------------------------------------------------------------
  // Setup: two businesses, one owner each.
  // ----------------------------------------------------------------
  const businessA = await registerBusiness("A");
  const businessB = await registerBusiness("B");

  const ownerALogin = await login(
    businessA.user.email,
    `Rbac-A-2026!`
  );

  const ownerBLogin = await login(
    businessB.user.email,
    `Rbac-B-2026!`
  );

  const ownerA = ownerALogin.accessToken;
  const ownerB = ownerBLogin.accessToken;

  // ----------------------------------------------------------------
  // Owner A creates a cashier employee.
  // ----------------------------------------------------------------
  const cashierEmail = `rbac-cashier-${uniqueId}@example.com`;
  const createdCashier = await request("/api/employees", {
    method: "POST",
    token: ownerA,
    body: {
      name: "Selam Cashier",
      email: cashierEmail,
      role: "CASHIER",
      password: "Cashier-Pass-2026!",
    },
  });

  assert.equal(createdCashier.status, 201, createdCashier.body.message);
  const cashierId = createdCashier.body.data.employee.id;
  userIds.push(cashierId);
  assert.equal(createdCashier.body.data.employee.role, "CASHIER");
  assert.equal(
    Object.hasOwn(createdCashier.body.data.employee, "passwordHash"),
    false,
    "passwordHash must never appear in employee responses"
  );

  // The owner cannot assign the OWNER role through employee creation.
  const ownerRoleAttempt = await request("/api/employees", {
    method: "POST",
    token: ownerA,
    body: {
      name: "Sneaky Owner",
      email: `rbac-sneaky-${uniqueId}@example.com`,
      role: "OWNER",
      password: "Sneaky-Pass-2026!",
    },
  });
  assert.equal(ownerRoleAttempt.status, 400);

  // ----------------------------------------------------------------
  // The cashier can log in and is correctly scoped.
  // ----------------------------------------------------------------
  const cashierLogin = await login(cashierEmail, "Cashier-Pass-2026!");
  const cashierToken = cashierLogin.accessToken;
  assert.equal(cashierLogin.user.role, "CASHIER");
  assert.equal(
    String(cashierLogin.user.businessId),
    String(businessA.business.id)
  );

  // Cashier may read products (needed for sales entry)...
  const productsForCashier = await request("/api/products", {
    token: cashierToken,
  });
  assert.equal(productsForCashier.status, 200);

  // ...but not expenses or reports.
  const expensesForCashier = await request("/api/expenses", {
    token: cashierToken,
  });
  assert.equal(expensesForCashier.status, 403);

  const reportsForCashier = await request("/api/reports/summary", {
    token: cashierToken,
  });
  assert.equal(reportsForCashier.status, 403);

  // Cashier cannot manage employees.
  const employeesForCashier = await request("/api/employees", {
    token: cashierToken,
  });
  assert.equal(employeesForCashier.status, 403);

  // Cashier cannot use the AI assistant (it exposes financial reports).
  const aiForCashier = await request("/api/ai/chat", {
    method: "POST",
    token: cashierToken,
    body: { message: "how are my sales today?" },
  });
  assert.equal(aiForCashier.status, 403);

  // ----------------------------------------------------------------
  // A manager gets broader access but still not employee management.
  // ----------------------------------------------------------------
  const managerEmail = `rbac-manager-${uniqueId}@example.com`;
  const createdManager = await request("/api/employees", {
    method: "POST",
    token: ownerA,
    body: {
      name: "Dawit Manager",
      email: managerEmail,
      role: "MANAGER",
      password: "Manager-Pass-2026!",
    },
  });
  assert.equal(createdManager.status, 201);
  userIds.push(createdManager.body.data.employee.id);

  const managerLogin = await login(managerEmail, "Manager-Pass-2026!");
  const managerToken = managerLogin.accessToken;

  const expensesForManager = await request("/api/expenses", {
    token: managerToken,
  });
  assert.equal(expensesForManager.status, 200);

  const aiForManager = await request("/api/ai/chat", {
    method: "POST",
    token: managerToken,
    body: { message: "how are my sales today?" },
  });
  assert.equal(aiForManager.status, 200);

  const employeesForManager = await request("/api/employees", {
    token: managerToken,
  });
  assert.equal(employeesForManager.status, 403);

  const settingsForManager = await request("/api/settings/profile", {
    method: "PUT",
    token: managerToken,
    body: { business: { name: "Hacked Name" } },
  });
  assert.equal(settingsForManager.status, 403);

  // ----------------------------------------------------------------
  // Cross-tenant isolation: owner B cannot touch A's employees.
  // ----------------------------------------------------------------
  const crossTenantList = await request("/api/employees", {
    token: ownerB,
  });
  assert.equal(crossTenantList.status, 200);
  assert.equal(
    crossTenantList.body.data.employees.length,
    0,
    "Owner B must not see business A's employees"
  );

  const crossTenantUpdate = await request(`/api/employees/${cashierId}`, {
    method: "PATCH",
    token: ownerB,
    body: { isActive: false },
  });
  assert.equal(crossTenantUpdate.status, 404);

  // ----------------------------------------------------------------
  // Deactivating an employee blocks their login.
  // ----------------------------------------------------------------
  const deactivated = await request(`/api/employees/${cashierId}`, {
    method: "PATCH",
    token: ownerA,
    body: { isActive: false },
  });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.data.employee.isActive, false);

  const inactiveLoginResult = await request("/api/auth/login", {
    method: "POST",
    body: { identifier: cashierEmail, password: "Cashier-Pass-2026!" },
  });
  assert.equal(inactiveLoginResult.status, 403, "Inactive employees must not log in");

  // The employee list for owner A contains the manager only (cashier inactive
  // but still listed — listEmployees returns all, active or not).
  const listA = await request("/api/employees", { token: ownerA });
  assert.equal(listA.status, 200);
  assert.equal(listA.body.data.employees.length, 2);

  // Password reset lets the owner set a new credential.
  const resetResult = await request(
    `/api/employees/${cashierId}/reset-password`,
    {
      method: "POST",
      token: ownerA,
      body: { password: "New-Cashier-Pass-2026!" },
    }
  );
  assert.equal(resetResult.status, 200);

  // Re-activate, then confirm the new password works.
  await request(`/api/employees/${cashierId}`, {
    method: "PATCH",
    token: ownerA,
    body: { isActive: true },
  });

  const reLogin = await login(cashierEmail, "New-Cashier-Pass-2026!");
  assert.equal(reLogin.user.role, "CASHIER");

  // Deleting the employee removes access entirely.
  const deleted = await request(`/api/employees/${cashierId}`, {
    method: "DELETE",
    token: ownerA,
  });
  assert.equal(deleted.status, 200);

  let deleteLoginFailed = false;
  try {
    await login(cashierEmail, "New-Cashier-Pass-2026!");
  } catch {
    deleteLoginFailed = true;
  }
  assert.ok(deleteLoginFailed, "Deleted employee must not be able to log in");});
