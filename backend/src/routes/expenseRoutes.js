const express = require("express");

const expenseController = require("../controllers/expenseController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requirePermission } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every expense endpoint requires authentication and tenant context.
router.use(authenticate, requireTenant);

router.post("/", requirePermission("expenses:write"), expenseController.create);
router.get("/", requirePermission("expenses:read"), expenseController.list);
router.get("/:expenseId", requirePermission("expenses:read"), expenseController.getById);
router.put("/:expenseId", requirePermission("expenses:write"), expenseController.update);
// Removing expense history is a management action.
router.delete("/:expenseId", requirePermission("expenses:delete"), expenseController.deactivate);

module.exports = router;
