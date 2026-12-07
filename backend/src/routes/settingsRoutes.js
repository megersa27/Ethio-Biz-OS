const express = require("express");
const settingsController = require("../controllers/settingsController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requireRole, requirePermission } = require("../middleware/roleMiddleware");

const router = express.Router();
router.use(authenticate, requireTenant);
router.get("/profile", settingsController.getProfile);
// Any employee may update their own personal profile; the service blocks
// business-level changes for anyone who is not the owner.
router.put("/profile", requirePermission("settings:self"), settingsController.updateProfile);

module.exports = router;
