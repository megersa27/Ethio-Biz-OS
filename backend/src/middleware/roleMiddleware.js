const { hasPermission } = require("../config/rbac");

// Restricts a route to users with one of the allowed roles.
// Roles are read from the database in authMiddleware, not from token claims.
function requireRole(...allowedRoles) {
  return function (req, res, next) {
    const role = req.user?.role;

    if (!role) {
      return res.status(403).json({
        success: false,
        message: "Authentication with a role is required",
      });
    }

    if (!allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action",
      });
    }

    next();
  };
}

// Restricts a route to roles holding a specific permission
// (for example "sales:write" or "inventory:read").
function requirePermission(requiredPermission) {
  return function (req, res, next) {
    const role = req.user?.role;

    if (!role) {
      return res.status(403).json({
        success: false,
        message: "Authentication with a role is required",
      });
    }

    if (!hasPermission(role, requiredPermission)) {
      return res.status(403).json({
        success: false,
        message: `Your role (${role}) cannot perform this action`,
      });
    }

    next();
  };
}

module.exports = { requireRole, requirePermission };
