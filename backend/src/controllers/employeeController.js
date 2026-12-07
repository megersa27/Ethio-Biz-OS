const {
  listEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  resetEmployeePassword,
} = require("../services/employeeService");

async function list(req, res, next) {
  try {
    const result = await listEmployees(req.tenantId);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function create(req, res, next) {
  try {
    const result = await createEmployee(
      req.tenantId,
      req.user.id,
      req.body
    );
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function update(req, res, next) {
  try {
    const result = await updateEmployee(
      req.tenantId,
      req.user.id,
      req.params.employeeId,
      req.body
    );
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function remove(req, res, next) {
  try {
    const result = await deleteEmployee(
      req.tenantId,
      req.params.employeeId
    );
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const result = await resetEmployeePassword(
      req.tenantId,
      req.params.employeeId,
      req.body
    );
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

module.exports = { list, create, update, remove, resetPassword };
