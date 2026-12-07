const express = require("express");

const inventoryController = require("../controllers/inventoryController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requirePermission } = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(authenticate, requireTenant);

// Recording stock movements changes stock levels.
router.post("/movements", requirePermission("inventory:write"), inventoryController.createMovement);
// Viewing the movement history is read-only.
router.get("/movements", requirePermission("inventory:read"), inventoryController.listMovements);

module.exports = router;
