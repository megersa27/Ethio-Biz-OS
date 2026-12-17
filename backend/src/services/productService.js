const mongoose = require("mongoose");
const Product = require("../models/Product");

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

function validatePrice(value, fieldName) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    throw createError(
      `${fieldName} must be a non-negative integer in santim`,
      400
    );
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeProductName(name) {
  return String(name || "").trim().replace(/\s+/g, " ");
}

async function findActiveProductByName(tenantId, name, excludeProductId) {
  const normalized = normalizeProductName(name);

  if (!normalized) {
    return null;
  }

  const query = {
    businessId: tenantId,
    isActive: true,
    name: {
      $regex: `^${escapeRegex(normalized)}$`,
      $options: "i",
    },
  };

  if (excludeProductId) {
    query._id = { $ne: excludeProductId };
  }

  return Product.findOne(query);
}

async function assertProductNameAvailable(tenantId, name, excludeProductId) {
  const existing = await findActiveProductByName(
    tenantId,
    name,
    excludeProductId
  );

  if (existing) {
    throw createError(
      "A product with this name already exists",
      409
    );
  }
}

// Create a product for the authenticated business only.
async function createProduct(tenantId, input = {}) {
  validateTenantId(tenantId);

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createError("A valid product object is required", 400);
  }

  if (typeof input.name !== "string" || !input.name.trim()) {
    throw createError("Product name is required", 400);
  }

  const name = normalizeProductName(input.name);

  if (name.length > 150) {
    throw createError("Product name cannot exceed 150 characters", 400);
  }

  await assertProductNameAvailable(tenantId, name);

  validatePrice(input.costPriceMinor, "Cost price");
  validatePrice(input.sellingPriceMinor, "Selling price");

  const stockQuantity = input.stockQuantity ?? 0;

  if (
    typeof stockQuantity !== "number" ||
    !Number.isFinite(stockQuantity) ||
    stockQuantity < 0
  ) {
    throw createError(
      "Stock quantity must be a non-negative finite number",
      400
    );
  }

  const minimumStockLevel = input.minimumStockLevel ?? 0;

  if (
    typeof minimumStockLevel !== "number" ||
    !Number.isFinite(minimumStockLevel) ||
    minimumStockLevel < 0
  ) {
    throw createError(
      "Minimum stock level must be a non-negative finite number",
      400
    );
  }

  const category = input.category ?? "General";
  const unit = normalizeProductName(input.unit ?? "piece");

  if (!unit) {
    throw createError("Unit is required", 400);
  }

  if (unit.length > 50) {
    throw createError("Unit cannot exceed 50 characters", 400);
  }

  const units = Array.isArray(input.units) ? input.units : [];
  const normalizedUnits = units.map((variant) => {
    if (!variant || typeof variant !== "object") {
      throw createError("Each unit variant must be a valid object", 400);
    }

    const name = normalizeProductName(variant.name);
    if (!name || name.length > 50) {
      throw createError("Unit variant name must be between 1 and 50 characters", 400);
    }

    const baseQuantity = Number(variant.baseQuantity);
    if (!Number.isFinite(baseQuantity) || baseQuantity <= 0) {
      throw createError("Unit variant base quantity must be greater than zero", 400);
    }

    validatePrice(variant.costPriceMinor, "Unit variant cost price");
    validatePrice(variant.sellingPriceMinor, "Unit variant selling price");

    return {
      name,
      baseQuantity,
      costPriceMinor: variant.costPriceMinor,
      sellingPriceMinor: variant.sellingPriceMinor,
    };
  });

  const names = normalizedUnits.map((variant) => variant.name.toLowerCase());
  if (names.includes(unit.toLowerCase()) || new Set(names).size !== names.length) {
    throw createError("Each unit name must be unique", 400);
  }

  // Explicitly select allowed fields.
  // Never accept businessId from the client.
  const product = await Product.create({
    businessId: tenantId,
    name,
    category,
    unit,
    costPriceMinor: input.costPriceMinor,
    sellingPriceMinor: input.sellingPriceMinor,
    stockQuantity,
    minimumStockLevel,
    units: normalizedUnits,
  });

  return product;
}

// Return products belonging to this business only.
async function listProducts(tenantId) {
  validateTenantId(tenantId);

  return Product.find({
    businessId: tenantId,
    isActive: true,
  }).sort({ updatedAt: -1, createdAt: -1 });
}

// Find a particular product inside this business only.
async function getProductById(tenantId, productId) {
  validateTenantId(tenantId);

  if (!mongoose.isValidObjectId(productId)) {
    throw createError("Invalid product ID", 400);
  }

  const product = await Product.findOne({
    _id: productId,
    businessId: tenantId,
    isActive: true,
  });

  if (!product) {
    throw createError("Product not found", 404);
  }

  return product;
}


async function updateProduct(tenantId, productId, input = {}) {
  validateTenantId(tenantId);

  if (!mongoose.isValidObjectId(productId)) {
    throw createError("Invalid product ID", 400);
  }

  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    throw createError("A valid product update object is required", 400);
  }

  const allowedFields = [
    "name",
    "category",
    "costPriceMinor",
    "sellingPriceMinor",
    "minimumStockLevel",
    "unit",
    "units",
  ];

  const protectedFields = [
    "businessId",
    "stockQuantity",
    "isActive",
    "_id",
    "createdAt",
    "updatedAt",
    "__v",
  ];

  const suppliedFields = Object.keys(input);

  // Reject attempts to edit tenant ownership or protected fields.
  const forbiddenField = suppliedFields.find((field) =>
    protectedFields.includes(field)
  );

  if (forbiddenField) {
    throw createError(
      `${forbiddenField} cannot be changed through product editing`,
      400
    );
  }

  // Reject fields this endpoint does not support.
  const unsupportedField = suppliedFields.find(
    (field) => !allowedFields.includes(field)
  );

  if (unsupportedField) {
    throw createError(
      `Unsupported product field: ${unsupportedField}`,
      400
    );
  }

  if (suppliedFields.length === 0) {
    throw createError("At least one field must be provided", 400);
  }

  const updates = {};

  if (Object.hasOwn(input, "name")) {
    if (typeof input.name !== "string" || !input.name.trim()) {
      throw createError("Product name is required", 400);
    }

    const name = normalizeProductName(input.name);

    if (name.length > 150) {
      throw createError(
        "Product name cannot exceed 150 characters",
        400
      );
    }

    await assertProductNameAvailable(tenantId, name, productId);

    updates.name = name;
  }

  if (Object.hasOwn(input, "category")) {
    if (typeof input.category !== "string") {
      throw createError("Category must be a string", 400);
    }

    const category = input.category.trim();

    if (category.length > 80) {
      throw createError(
        "Category cannot exceed 80 characters",
        400
      );
    }

    updates.category = category;
  }

  if (Object.hasOwn(input, "costPriceMinor")) {
    validatePrice(input.costPriceMinor, "Cost price");
    updates.costPriceMinor = input.costPriceMinor;
  }

  if (Object.hasOwn(input, "sellingPriceMinor")) {
    validatePrice(input.sellingPriceMinor, "Selling price");
    updates.sellingPriceMinor = input.sellingPriceMinor;
  }

  if (Object.hasOwn(input, "minimumStockLevel")) {
    if (
      typeof input.minimumStockLevel !== "number" ||
      !Number.isFinite(input.minimumStockLevel) ||
      input.minimumStockLevel < 0
    ) {
      throw createError(
        "Minimum stock level must be a non-negative finite number",
        400
      );
    }

    updates.minimumStockLevel = input.minimumStockLevel;
  }

  if (Object.hasOwn(input, "unit")) {
    if (typeof input.unit !== "string") {
      throw createError("Unit must be a string", 400);
    }

    const unit = normalizeProductName(input.unit);

    if (!unit) {
      throw createError("Unit is required", 400);
    }

    if (unit.length > 50) {
      throw createError("Unit cannot exceed 50 characters", 400);
    }

    updates.unit = unit;
  }

  if (Object.hasOwn(input, "units")) {
    if (!Array.isArray(input.units)) {
      throw createError("Units must be an array", 400);
    }

    const normalizedUnits = input.units.map((variant) => {
      if (!variant || typeof variant !== "object") {
        throw createError("Each unit variant must be a valid object", 400);
      }

      const name = normalizeProductName(variant.name);
      const baseQuantity = Number(variant.baseQuantity);

      if (!name || name.length > 50) {
        throw createError("Unit variant name must be between 1 and 50 characters", 400);
      }
      if (!Number.isFinite(baseQuantity) || baseQuantity <= 0) {
        throw createError("Unit variant base quantity must be greater than zero", 400);
      }

      validatePrice(variant.costPriceMinor, "Unit variant cost price");
      validatePrice(variant.sellingPriceMinor, "Unit variant selling price");

      return {
        name,
        baseQuantity,
        costPriceMinor: variant.costPriceMinor,
        sellingPriceMinor: variant.sellingPriceMinor,
      };
    });

    const baseUnit = typeof input.unit === "string"
      ? normalizeProductName(input.unit)
      : null;
    const names = normalizedUnits.map((variant) => variant.name.toLowerCase());

    if ((baseUnit && names.includes(baseUnit.toLowerCase())) || new Set(names).size !== names.length) {
      throw createError("Each unit name must be unique", 400);
    }

    updates.units = normalizedUnits;
  }

  // The businessId in this query is essential for tenant isolation.
  const product = await Product.findOneAndUpdate(
    {
      _id: productId,
      businessId: tenantId,
      isActive: true,
    },
    {
      $set: updates,
    },
    {
  returnDocument: "after",
  runValidators: true,
}
  );

  if (!product) {
    throw createError("Product not found", 404);
  }

  return product;
}


async function deleteProduct(tenantId, productId) {
  validateTenantId(tenantId);

  if (!mongoose.isValidObjectId(productId)) {
    throw createError("Invalid product ID", 400);
  }

  const product = await Product.findOneAndUpdate(
    {
      _id: productId,
      businessId: tenantId,
      isActive: true,
    },
    {
      $set: { isActive: false },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  );

  if (!product) {
    throw createError("Product not found", 404);
  }

  return product;
}

module.exports = {
  createProduct,
  listProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
