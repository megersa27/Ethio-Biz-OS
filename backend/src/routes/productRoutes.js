
const express = require("express");

const productController = require("../controllers/productController");
const { authenticate } = require("../middleware/authMiddleware");
const { requireTenant } = require("../middleware/tenantMiddleware");
const { requirePermission } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every product endpoint requires authentication and tenant context.
router.use(authenticate, requireTenant);

router.post("/", requirePermission("products:write"), productController.create);
router.get("/", requirePermission("products:read"), productController.list);
router.get("/:productId", requirePermission("products:read"), productController.getById);
router.patch("/:productId", requirePermission("products:write"), productController.update);
// Permanently removing products is a management action.
router.delete("/:productId", requirePermission("products:delete"), productController.delete);

module.exports = router;
