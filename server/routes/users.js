// M1 - Phase 2 - routes/users.js
// User CRUD + role assignment. All routes require a valid JWT.
// Create / update / delete / assign-role are limited to Super Admin + Admin.

const express = require('express')

const User = require('../models/User')
const Role = require('../models/Role')
const { protect } = require('../middleware/auth')
const { roleGuard } = require('../middleware/roleGuard')
const { sendSuccess, sendError } = require('../utils/apiResponse')
const { writeAuditLog } = require('../utils/writeAuditLog')
const { sendWelcomeEmail } = require('../utils/emailService')

const router = express.Router()

const generateTempPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%'
  let out = ''
  for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

const sameId = (a, b) => String(a) === String(b)

// GET /api/users
router.get('/', protect, async (req, res, next) => {
  try {
    const { department, role, search, isActive } = req.query
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20))

    const query = {}
    if (department) query.department = department
    if (isActive !== undefined) query.isActive = isActive === 'true'

    if (role) {
      const roleDoc = await Role.findOne({ name: role }).lean()
      if (roleDoc) query.role = roleDoc._id
      else query.role = null
    }

    if (search) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      query.$or = [{ name: regex }, { email: regex }]
    }

    const [total, users] = await Promise.all([
      User.countDocuments(query),
      User.find(query)
        .select('-password')
        .populate('role')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
    ])

    return sendSuccess(res, {
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      count: users.length,
      users
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/users/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password').populate('role').lean()
    if (!user) return sendError(res, 'User not found', 'USER_NOT_FOUND', 404)
    return sendSuccess(res, { user })
  } catch (err) {
    next(err)
  }
})

// POST /api/users
router.post('/', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const { name, email, department, roleId, managerId } = req.body
    if (!name || !email || !department || !roleId) {
      return sendError(res, 'name, email, department and roleId are required', 'MISSING_FIELDS', 400)
    }

    const normalisedEmail = String(email).toLowerCase().trim()
    const exists = await User.findOne({ email: normalisedEmail }).lean()
    if (exists) return sendError(res, 'Email already registered', 'EMAIL_EXISTS', 400)

    const tempPassword = req.body.password || generateTempPassword()

    const user = new User({
      name,
      email: normalisedEmail,
      password: tempPassword,
      department,
      role: roleId,
      managerId: managerId || undefined
    })
    await user.save()
    await user.populate('role')

    sendWelcomeEmail({ to: user.email, name: user.name, tempPassword })

    writeAuditLog({
      action: 'user_invited',
      performedBy: req.user._id,
      targetEntity: `User: ${user.name}`,
      department: user.department,
      ipAddress: req.ip,
      detail: `${req.user.name} invited ${user.name} (${user.email})`,
      metadata: { newUserId: user._id, role: user.role?.name }
    })

    return sendSuccess(res, { user: user.toJSON() }, 201)
  } catch (err) {
    next(err)
  }
})

// PUT /api/users/:id
router.put('/:id', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const { password, _id, role, ...rest } = req.body
    const updates = { ...rest }

    if (role !== undefined) {
      if (sameId(req.params.id, req.user._id)) {
        return sendError(res, 'You cannot change your own role', 'CANNOT_CHANGE_OWN_ROLE', 400)
      }
      updates.role = role
    }

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    }).select('-password').populate('role')

    if (!user) return sendError(res, 'User not found', 'USER_NOT_FOUND', 404)
    return sendSuccess(res, { user })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/users/:id  (soft delete: isActive = false)
router.delete('/:id', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    if (sameId(req.params.id, req.user._id)) {
      return sendError(res, 'You cannot deactivate your own account', 'CANNOT_DEACTIVATE_SELF', 400)
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    ).select('-password').populate('role')

    if (!user) return sendError(res, 'User not found', 'USER_NOT_FOUND', 404)

    return sendSuccess(res, { message: 'User deactivated', user })
  } catch (err) {
    next(err)
  }
})

// POST /api/users/:id/assign-role
router.post('/:id/assign-role', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const { roleId } = req.body
    if (!roleId) return sendError(res, 'roleId is required', 'MISSING_ROLE', 400)

    if (sameId(req.params.id, req.user._id)) {
      return sendError(res, 'You cannot change your own role', 'CANNOT_CHANGE_OWN_ROLE', 400)
    }

    const targetUser = await User.findById(req.params.id).populate('role')
    if (!targetUser) return sendError(res, 'User not found', 'USER_NOT_FOUND', 404)

    const newRole = await Role.findById(roleId).lean()
    if (!newRole) return sendError(res, 'Role not found', 'ROLE_NOT_FOUND', 404)

    const previousRoleName = targetUser.role?.name || 'None'
    targetUser.role = newRole._id
    await targetUser.save({ validateBeforeSave: false })
    await targetUser.populate('role')

    writeAuditLog({
      action: 'role_changed',
      performedBy: req.user._id,
      targetEntity: `User: ${targetUser.name}`,
      department: targetUser.department,
      ipAddress: req.ip,
      detail: `${req.user.name} changed ${targetUser.name}'s role from ${previousRoleName} to ${newRole.name}`,
      metadata: { previousRole: previousRoleName, newRole: newRole.name }
    })

    return sendSuccess(res, { user: targetUser.toJSON() })
  } catch (err) {
    next(err)
  }
})

module.exports = router
