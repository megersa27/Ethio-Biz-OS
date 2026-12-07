const express = require("express");

const employeeController = require("../controllers/employeeController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// All employee endpoints require authentication and tenant context.
router.use(authenticate, requireTenant);

// Every employee operation is owner-only: managing staff is a business
// ownership concern, not a manager or cashier responsibility.
router.use(requireRole("OWNER"));

router.get("/", employeeController.list);
router.post("/", employeeController.create);
router.patch("/:employeeId", employeeController.update);
router.delete("/:employeeId", employeeController.remove);
router.post("/:employeeId/reset-password", employeeController.resetPassword);

module.exports = router;
