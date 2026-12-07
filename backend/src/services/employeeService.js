// Employee management service.
// All operations are scoped to the authenticated business (tenantId).
// Only the OWNER can manage employees; that check lives on the route level.

const mongoose = require("mongoose");
const User = require("../models/User");
const { hashPassword } = require("../utils/password");
const { ASSIGNABLE_ROLES } = require("../config/rbac");

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validateTenantId(tenantId) {
  if (!tenantId || !mongoose.isValidObjectId(tenantId)) {
    throw createError("A valid business context is required", 403);
  }
}

function validateUserId(userId) {
  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw createError("A valid authenticated user is required", 401);
  }
}

// Safe view of an employee — never return passwordHash.
function employeeView(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email || null,
    phone: user.phone || null,
    role: user.role,
    photo: user.photo || "",
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    createdBy: user.createdBy || null,
  };
}

// ----------------------------------------------------------------
// List all employees for the business (excluding the owner).
// ----------------------------------------------------------------
async function listEmployees(tenantId) {
  validateTenantId(tenantId);

  const employees = await User.find({
    businessId: tenantId,
    role: { $in: ASSIGNABLE_ROLES },
  })
    .sort({ createdAt: -1 })
    .lean();

  return { employees: employees.map(employeeView) };
}

// ----------------------------------------------------------------
// Create a new employee account under this business.
// ----------------------------------------------------------------
async function createEmployee(tenantId, ownerId, input = {}) {
  validateTenantId(tenantId);
  validateUserId(ownerId);

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createError("A valid employee object is required", 400);
  }

  const allowedFields = ["name", "email", "phone", "role", "password"];
  const unknownField = Object.keys(input).find(
    (field) => !allowedFields.includes(field)
  );
  if (unknownField) {
    throw createError(`Unsupported field: ${unknownField}`, 400);
  }

  const { name, email, phone, role, password } = input;

  if (typeof name !== "string" || !name.trim()) {
    throw createError("Employee name is required", 400);
  }
  if (name.trim().length > 100) {
    throw createError("Name cannot exceed 100 characters", 400);
  }

  if (!ASSIGNABLE_ROLES.includes(role)) {
    throw createError(
      `Role must be one of: ${ASSIGNABLE_ROLES.join(", ")}`,
      400
    );
  }

  const normalizedEmail = email?.trim().toLowerCase() || null;
  const normalizedPhone = phone
    ? phone.replace(/\D/g, "")
    : null;

  if (!normalizedEmail && !normalizedPhone) {
    throw createError("Email or phone number is required", 400);
  }

  if (
    normalizedEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    throw createError("Please provide a valid email address", 400);
  }

  if (phone && (!normalizedPhone || normalizedPhone.length !== 10)) {
    throw createError("Phone number must be exactly 10 digits", 400);
  }

  if (typeof password !== "string" || password.length < 8) {
    throw createError("Password must be at least 8 characters", 400);
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw createError("Password must not exceed 72 UTF-8 bytes", 400);
  }

  // Check for duplicate email/phone across the whole user collection.
  const conditions = [];
  if (normalizedEmail) conditions.push({ email: normalizedEmail });
  if (normalizedPhone) conditions.push({ phone: normalizedPhone });

  const existing = await User.findOne({ $or: conditions });
  if (existing) {
    throw createError(
      "An account with this email or phone already exists",
      409
    );
  }

  const passwordHash = await hashPassword(password);

  const user = await User.create({
    businessId: tenantId,
    name: name.trim(),
    email: normalizedEmail,
    phone: normalizedPhone,
    passwordHash,
    role,
    createdBy: ownerId,
  });

  return { employee: employeeView(user) };
}

// ----------------------------------------------------------------
// Update an employee's name, role, and/or active status.
// ----------------------------------------------------------------
async function updateEmployee(tenantId, ownerId, employeeId, input = {}) {
  validateTenantId(tenantId);
  validateUserId(ownerId);

  if (!mongoose.isValidObjectId(employeeId)) {
    throw createError("Invalid employee ID", 400);
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createError("A valid update object is required", 400);
  }

  const allowedFields = ["name", "role", "isActive"];
  const unknownField = Object.keys(input).find(
    (field) => !allowedFields.includes(field)
  );
  if (unknownField) {
    throw createError(`Unsupported field: ${unknownField}`, 400);
  }

  if (Object.keys(input).length === 0) {
    throw createError("At least one field to update is required", 400);
  }

  const employee = await User.findOne({
    _id: employeeId,
    businessId: tenantId,
    role: { $in: ASSIGNABLE_ROLES }, // Cannot edit the OWNER via this route.
  });

  if (!employee) {
    throw createError("Employee not found", 404);
  }

  if (input.name !== undefined) {
    if (typeof input.name !== "string" || !input.name.trim()) {
      throw createError("Name must be a non-empty string", 400);
    }
    if (input.name.trim().length > 100) {
      throw createError("Name cannot exceed 100 characters", 400);
    }
    employee.name = input.name.trim();
  }

  if (input.role !== undefined) {
    if (!ASSIGNABLE_ROLES.includes(input.role)) {
      throw createError(
        `Role must be one of: ${ASSIGNABLE_ROLES.join(", ")}`,
        400
      );
    }
    employee.role = input.role;
  }

  if (input.isActive !== undefined) {
    if (typeof input.isActive !== "boolean") {
      throw createError("isActive must be a boolean", 400);
    }
    employee.isActive = input.isActive;
  }

  await employee.save();

  return { employee: employeeView(employee) };
}

// ----------------------------------------------------------------
// Permanently delete an employee account.
// ----------------------------------------------------------------
async function deleteEmployee(tenantId, employeeId) {
  validateTenantId(tenantId);

  if (!mongoose.isValidObjectId(employeeId)) {
    throw createError("Invalid employee ID", 400);
  }

  const employee = await User.findOneAndDelete({
    _id: employeeId,
    businessId: tenantId,
    role: { $in: ASSIGNABLE_ROLES },
  });

  if (!employee) {
    throw createError("Employee not found", 404);
  }

  return { deleted: true };
}

// ----------------------------------------------------------------
// Reset an employee's password (owner-initiated).
// ----------------------------------------------------------------
async function resetEmployeePassword(
  tenantId,
  employeeId,
  input = {}
) {
  validateTenantId(tenantId);

  if (!mongoose.isValidObjectId(employeeId)) {
    throw createError("Invalid employee ID", 400);
  }

  const { password } = input;

  if (typeof password !== "string" || password.length < 8) {
    throw createError("New password must be at least 8 characters", 400);
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw createError("Password must not exceed 72 UTF-8 bytes", 400);
  }

  const employee = await User.findOne({
    _id: employeeId,
    businessId: tenantId,
    role: { $in: ASSIGNABLE_ROLES },
  }).select("+passwordHash");

  if (!employee) {
    throw createError("Employee not found", 404);
  }

  employee.passwordHash = await hashPassword(password);
  await employee.save();

  return { reset: true };
}

module.exports = {
  listEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  resetEmployeePassword,
};
