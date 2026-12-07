
require("dotenv").config();

const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const app = require("../src/app");
const connectDB = require("../src/config/database");
const Business = require("../src/models/Business");
const User = require("../src/models/User");
const Product = require("../src/models/Product");

test("AI inventory responses are isolated by authenticated business", async (t) => {
  await connectDB();

  const server = app.listen(0);

  await new Promise((resolve) => server.once("listening", resolve));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const businessIds = [];

  t.after(async () => {
    if (businessIds.length) {
      await Product.deleteMany({ businessId: { $in: businessIds } });
      await User.deleteMany({ businessId: { $in: businessIds } });
      await Business.deleteMany({ _id: { $in: businessIds } });
    }

    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    await mongoose.disconnect();
  });

  async function request(path, options = {}) {
    const headers = {
      "Content-Type": "application/json",
      ...(options.token
        ? { Authorization: `Bearer ${options.token}` }
        : {}),
    };

    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      ...(options.body
        ? { body: JSON.stringify(options.body) }
        : {}),
    });

    const body = await response.json();

    return {
      status: response.status,
      body,
    };
  }

  const unique = `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const accounts = [
    {
      businessName: `AI Tenant A ${unique}`,
      ownerName: "Owner A",
      email: `ai-owner-a-${unique}@example.com`,
      password: "TestPassword123!",
    },
    {
      businessName: `AI Tenant B ${unique}`,
      ownerName: "Owner B",
      email: `ai-owner-b-${unique}@example.com`,
      password: "TestPassword123!",
    },
  ];

  const registrations = [];

  for (const account of accounts) {
    const result = await request("/api/auth/register", {
      method: "POST",
      body: account,
    });

    assert.equal(result.status, 201, JSON.stringify(result.body));

    const businessId = result.body.data?.business?.id;
    assert.ok(businessId, "Registration should return a business ID");

    businessIds.push(businessId);
    registrations.push(account);
  }

  async function login(account) {
    const result = await request("/api/auth/login", {
      method: "POST",
      body: {
        identifier: account.email,
        password: account.password,
      },
    });

    assert.equal(result.status, 200, JSON.stringify(result.body));

    const token = result.body.data?.accessToken;
    assert.ok(token, "Login should return an access token");

    return token;
  }

  const tokenA = await login(accounts[0]);
  const tokenB = await login(accounts[1]);

  const productAName = `AI-PRIVATE-PRODUCT-A-${unique}`;
  const productBName = `AI-PRIVATE-PRODUCT-B-${unique}`;

  async function createProduct(token, name, forgedBusinessId) {
    const result = await request("/api/products", {
      method: "POST",
      token,
      body: {
        name,
        category: "General",
        unit: "piece",
        costPriceMinor: 1000,
        sellingPriceMinor: 1500,
        stockQuantity: 10,
        businessId: forgedBusinessId,
      },
    });

    assert.equal(result.status, 201, JSON.stringify(result.body));
  }

  await createProduct(tokenA, productAName, businessIds[1]);
  await createProduct(tokenB, productBName, businessIds[0]);

  // Business A asks its AI about inventory.
  const aiA = await request("/api/ai/chat", {
    method: "POST",
    token: tokenA,
    body: {
      message: "Show me my inventory",
    },
  });

  assert.equal(aiA.status, 200, JSON.stringify(aiA.body));
  assert.equal(aiA.body.success, true);

  const productsA = aiA.body.data?.data?.products || [];
  const namesA = productsA.map((product) => product.name);

  assert.ok(
    namesA.includes(productAName),
    "Business A should see its own product"
  );

  assert.ok(
    !namesA.includes(productBName),
    "Business A must not see Business B's product"
  );

  // Business B asks its AI about inventory.
  const aiB = await request("/api/ai/chat", {
    method: "POST",
    token: tokenB,
    body: {
      message: "Show me my inventory",
    },
  });

  assert.equal(aiB.status, 200, JSON.stringify(aiB.body));
  assert.equal(aiB.body.success, true);

  const productsB = aiB.body.data?.data?.products || [];
  const namesB = productsB.map((product) => product.name);

  assert.ok(
    namesB.includes(productBName),
    "Business B should see its own product"
  );

  assert.ok(
    !namesB.includes(productAName),
    "Business B must not see Business A's product"
  );

  // A forged businessId in the AI request must not change the tenant.
  const forgedRequest = await request("/api/ai/chat", {
    method: "POST",
    token: tokenA,
    body: {
      message: "Show me my inventory",
      businessId: businessIds[1],
    },
  });

  assert.equal(
    forgedRequest.status,
    200,
    JSON.stringify(forgedRequest.body)
  );

  const forgedProducts = forgedRequest.body.data?.data?.products || [];
  const forgedNames = forgedProducts.map((product) => product.name);

  assert.ok(forgedNames.includes(productAName));
  assert.ok(!forgedNames.includes(productBName));

  // Unauthenticated users must not access the AI endpoint.
  const anonymousRequest = await request("/api/ai/chat", {
    method: "POST",
    body: {
      message: "Show me my inventory",
    },
  });

  assert.equal(anonymousRequest.status, 401);
});
