
const express = require("express");

const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requirePermission } = require("../middleware/roleMiddleware");
const { createRateLimiter } = require("../middleware/rateLimitMiddleware");
const { chatWithAI } = require("../controllers/aiController");

// The AI chat triggers report aggregations on every request, so throttle it.
const aiChatRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: "Too many AI requests. Please wait a moment before asking again.",
});

const router = express.Router();

// POST /api/ai/chat
router.post(
  "/chat",
  authenticate,
  requireTenant,
  // The AI assistant exposes business financial reports.
  requirePermission("ai:use"),
  aiChatRateLimit,
  chatWithAI
);

module.exports = router;
