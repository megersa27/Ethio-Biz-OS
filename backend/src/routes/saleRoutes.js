const express = require("express");

const saleController = require("../controllers/saleController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requirePermission } = require("../middleware/roleMiddleware");

const router = express.Router();

// All sales operations require authentication and tenant context.
router.use(authenticate, requireTenant);

// Keep static paths before the dynamic saleId route.
router.get("/", requirePermission("sales:read"), saleController.list);
router.post("/units", requirePermission("sales:write"), saleController.createUnit);
router.get("/:saleId", requirePermission("sales:read"), saleController.getById);

router.post("/", requirePermission("sales:write"), saleController.create);
// Recording additional payments on credit sales.
router.post("/:saleId/payments", requirePermission("sales:payment"), saleController.recordPayment);
// Cancelling a sale reverses stock and financial history.
router.post("/:saleId/cancel", requirePermission("sales:cancel"), saleController.cancel);
// Issuing refunds returns money to customers.
router.post("/:saleId/refunds", requirePermission("sales:refund"), saleController.recordRefund);

module.exports = router;
