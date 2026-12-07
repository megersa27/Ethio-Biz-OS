const express = require("express");

const customerController = require("../controllers/customerController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requirePermission } = require("../middleware/roleMiddleware");

const router = express.Router();

// All customer endpoints require authentication and tenant context.
router.use(authenticate, requireTenant);

router.post("/", requirePermission("customers:write"), customerController.create);
router.get("/", requirePermission("customers:read"), customerController.list);
router.get("/:customerId", requirePermission("customers:read"), customerController.getById);
router.put("/:customerId", requirePermission("customers:write"), customerController.update);
router.delete("/:customerId", requirePermission("customers:write"), customerController.deactivate);

module.exports = router;
