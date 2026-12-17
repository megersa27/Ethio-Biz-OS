require("dotenv").config();

const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const app = require("../src/app");
const connectDB = require("../src/config/database");
const Business = require("../src/models/Business");
const User = require("../src/models/User");
const Product = require("../src/models/Product");

test("creating a product with an existing name is rejected", async (t) => {
  await connectDB();

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const businessIds = [];

  t.after(async () => {
    try {
      if (businessIds.length) {
        await Product.deleteMany({ businessId: { $in: businessIds } });
        await User.deleteMany({ businessId: { $in: businessIds } });
        await Business.deleteMany({ _id: { $in: businessIds } });
      }
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });

      await mongoose.disconnect();
    }
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(path, options = {}) {
    const headers = {
      "Content-Type": "application/json",
    };

    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });

    return {
      status: response.status,
      body: await response.json(),
    };
  }

  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const email = `dup-product-${uniqueId}@example.com`;
  const password = "Duplicate-Test-2026!";

  const register = await request("/api/auth/register", {
    method: "POST",
    body: {
      businessName: `Duplicate Product Shop ${uniqueId}`,
      ownerName: "Owner",
      email,
      password,
    },
  });

  assert.equal(register.status, 201, register.body.message);
  const businessId = register.body.data?.business?.id;
  if (businessId) businessIds.push(businessId);

  const login = await request("/api/auth/login", {
    method: "POST",
    body: { identifier: email, password },
  });

  assert.equal(login.status, 200, login.body.message);
  const token = login.body.data.accessToken;

  const productBody = {
    name: "Cooking Oil 5L",
    category: "Groceries",
    unit: "piece",
    costPriceMinor: 10000,
    sellingPriceMinor: 12000,
    stockQuantity: 4,
    minimumStockLevel: 2,
  };

  const first = await request("/api/products", {
    method: "POST",
    token,
    body: productBody,
  });

  assert.equal(first.status, 201);

  const duplicate = await request("/api/products", {
    method: "POST",
    token,
    body: {
      ...productBody,
      name: "  cooking oil 5l  ",
      stockQuantity: 10,
    },
  });

  assert.equal(duplicate.status, 409);
  assert.match(
    String(duplicate.body.message || ""),
    /already exists/i
  );

  const listed = await request("/api/products", { token });
  assert.equal(listed.status, 200);
  assert.equal(listed.body.data.products.length, 1);
});
