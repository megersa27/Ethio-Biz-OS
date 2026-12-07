
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const connectDB = require("../src/config/database");
const { getMongoUri } = require("../src/config/database");

const DEFAULT_URI = "mongodb://127.0.0.1:27017/ethioBiz";

test("getMongoUri falls back to the local development database when no env value is supplied", () => {
  const previousMongoUri = process.env.MONGODB_URI;
  const previousMongoUriAlt = process.env.MONGO_URI;

  delete process.env.MONGODB_URI;
  delete process.env.MONGO_URI;

  try {
    assert.equal(getMongoUri(), DEFAULT_URI);
  } finally {
    if (previousMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = previousMongoUri;
    }

    if (previousMongoUriAlt === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = previousMongoUriAlt;
    }
  }
});

test("connectDB falls back to the local database when a configured MongoDB URI is unreachable", async () => {
  const previousMongoUri = process.env.MONGODB_URI;
  const previousMongoUriAlt = process.env.MONGO_URI;
  const originalConnect = mongoose.connect;
  const originalDisconnect = mongoose.disconnect;

  const configuredUri = "mongodb://127.0.0.1:65535/ethioBiz";
  const attemptedUris = [];

  process.env.MONGODB_URI = configuredUri;
  delete process.env.MONGO_URI;

  mongoose.disconnect = async () => {};
  mongoose.connect = async (uri) => {
    attemptedUris.push(uri);

    if (uri === configuredUri) {
      throw new Error("Simulated unreachable MongoDB server");
    }

    return {};
  };

  try {
    assert.equal(getMongoUri(), configuredUri);

    await connectDB();

    assert.deepEqual(attemptedUris, [
      configuredUri,
      DEFAULT_URI,
    ]);
  } finally {
    mongoose.connect = originalConnect;
    mongoose.disconnect = originalDisconnect;

    if (previousMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = previousMongoUri;
    }

    if (previousMongoUriAlt === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = previousMongoUriAlt;
    }
  }
});
