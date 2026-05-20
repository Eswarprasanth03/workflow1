// M3 - Phase 2 - routes/tasks.js
// Approval task inbox + approve / reject / request-changes actions.
// All routes require auth. Mutating actions also notify, audit, and email.
//
// NOTE: workflowEngine is lazy-required inside the handlers so this file
// can load before /utils/workflowEngine.js exists (Sprint 5).

const express = require('express')

const Task = require('../models/Task')
const User = require('../models/User')
const { protect } = require('../middleware/auth')
const { sendSuccess, sendError } = require('../utils/apiResponse')
const { createNotification } = require('../utils/createNotification')
const { writeAuditLog } = require('../utils/writeAuditLog')
const {
  sendApprovalEmail,
  sendRejectionEmail
} = require('../utils/emailService')

const router = express.Router()

const ELEVATED_ROLES = ['Super Admin', 'Admin', 'Manager']
const isElevated = (user) => ELEVATED_ROLES.includes(user?.role?.name)
const sameId = (a, b) => String(a) === String(b)

const tryAdvanceWorkflow = async (taskId, outcome) => {
  try {
    const { advanceWorkflow } = require('../utils/workflowEngine')
    await advanceWorkflow(taskId, outcome)
  } catch (err) {
    console.error('advanceWorkflow error:', err.message)
  }
}

// GET /api/tasks/my-tasks
router.get('/my-tasks', protect, async (req, res, next) => {
  try {
    const query = { assignedTo: req.user._id }
    if (req.query.status) query.status = req.query.status
    if (req.query.type) query.type = req.query.type

    const tasks = await Task.find(query)
      .populate('submittedBy', 'name email department')
      .populate('workflowId', 'title')
      .populate({ path: 'formResponseId', select: 'formData status' })
      .sort({ dueDate: 1, createdAt: -1 })
      .lean()

    return sendSuccess(res, { count: tasks.length, tasks })
  } catch (err) {
    next(err)
  }
})

// GET /api/tasks/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('submittedBy', 'name email department')
      .populate('assignedTo', 'name email department')
      .populate('workflowId', 'title')
      .populate({ path: 'formResponseId', select: 'formData status attachments' })
      .populate({
        path: 'approvalHistory.performedBy',
        select: 'name email',
        populate: { path: 'role', select: 'name' }
      })
      .populate('parallelApprovers', 'name email')
      .populate('parallelApprovals.userId', 'name email')
      .lean()

    if (!task) return sendError(res, 'Task not found', 'TASK_NOT_FOUND', 404)

    const allowed =
      sameId(task.assignedTo?._id, req.user._id) ||
      sameId(task.submittedBy?._id, req.user._id) ||
      isElevated(req.user)

    if (!allowed) {
      return sendError(res, 'Not authorised to view this task', 'FORBIDDEN', 403)
    }

    return sendSuccess(res, { task })
  } catch (err) {
    next(err)
  }
})

// Internal helper: ensure caller can act on this task.
const requireApprover = (task, user) => {
  const allowed = sameId(task.assignedTo, user._id) || isElevated(user)
  if (allowed) return null

  if (task.approvalType === 'parallel') {
    const inParallel = (task.parallelApprovers || []).some(p => sameId(p, user._id))
    if (inParallel) return null
  }
  return 'Not authorised to act on this task'
}

// POST /api/tasks/:id/approve
router.post('/:id/approve', protect, async (req, res, next) => {
  try {
    const { comment } = req.body || {}

    const task = await Task.findById(req.params.id)
    if (!task) return sendError(res, 'Task not found', 'TASK_NOT_FOUND', 404)
    if (task.status !== 'pending') {
      return sendError(res, `Task is already ${task.status}`, 'INVALID_STATE', 400)
    }

    const denial = requireApprover(task, req.user)
    if (denial) return sendError(res, denial, 'FORBIDDEN', 403)

    // Parallel approvals: record this vote, check if all approved
    if (task.approvalType === 'parallel' && task.parallelApprovers?.length > 0) {
      const idx = (task.parallelApprovals || []).findIndex(p => sameId(p.userId, req.user._id))
      if (idx >= 0) {
        task.parallelApprovals[idx].status = 'approved'
        task.parallelApprovals[idx].decidedAt = new Date()
      } else {
        task.parallelApprovals.push({
          userId: req.user._id,
          status: 'approved',
          decidedAt: new Date()
        })
      }
      task.approvalHistory.push({
        action: 'approved',
        performedBy: req.user._id,
        performedAt: new Date(),
        comment: comment || undefined
      })

      const allApproved = task.parallelApprovers.every(approverId =>
        task.parallelApprovals.some(pa =>
          sameId(pa.userId, approverId) && pa.status === 'approved'
        )
      )

      if (!allApproved) {
        await task.save()
        return sendSuccess(res, {
          message: 'Approval recorded, awaiting other approvers',
          task: task.toObject()
        })
      }
    } else {
      // Sequential: single approver
      task.approvalHistory.push({
        action: 'approved',
        performedBy: req.user._id,
        performedAt: new Date(),
        comment: comment || undefined
      })
    }

    task.status = 'approved'
    await task.save()

    tryAdvanceWorkflow(task._id, 'approved')

    writeAuditLog({
      action: 'task_approved',
      performedBy: req.user._id,
      targetEntity: `Task: ${task.title}`,
      department: req.user.department,
      ipAddress: req.ip,
      detail: `${req.user.name} approved "${task.title}"`,
      metadata: { taskId: task._id, comment: comment || null }
    })

    if (task.submittedBy) {
      createNotification({
        userId: task.submittedBy,
        title: 'Request approved',
        message: `Your request "${task.title}" has been approved.`,
        type: 'approval',
        taskId: task._id,
        triggeredBy: req.user._id
      })

      const submitter = await User.findById(task.submittedBy).select('name email').lean()
      if (submitter?.email) {
        sendApprovalEmail({
          to: submitter.email,
          submitterName: submitter.name,
          taskTitle: task.title,
          approverName: req.user.name,
          comment
        })
      }
    }

    return sendSuccess(res, { task: task.toObject() })
  } catch (err) {
    next(err)
  }
})

// POST /api/tasks/:id/reject
router.post('/:id/reject', protect, async (req, res, next) => {
  try {
    const { comment } = req.body || {}
    if (!comment || !String(comment).trim()) {
      return sendError(res, 'A rejection comment is required', 'COMMENT_REQUIRED', 400)
    }

    const task = await Task.findById(req.params.id)
    if (!task) return sendError(res, 'Task not found', 'TASK_NOT_FOUND', 404)
    if (task.status !== 'pending') {
      return sendError(res, `Task is already ${task.status}`, 'INVALID_STATE', 400)
    }

    const denial = requireApprover(task, req.user)
    if (denial) return sendError(res, denial, 'FORBIDDEN', 403)

    if (task.approvalType === 'parallel' && task.parallelApprovers?.length > 0) {
      const idx = (task.parallelApprovals || []).findIndex(p => sameId(p.userId, req.user._id))
      if (idx >= 0) {
        task.parallelApprovals[idx].status = 'rejected'
        task.parallelApprovals[idx].decidedAt = new Date()
      } else {
        task.parallelApprovals.push({
          userId: req.user._id,
          status: 'rejected',
          decidedAt: new Date()
        })
      }
    }

    task.approvalHistory.push({
      action: 'rejected',
      performedBy: req.user._id,
      performedAt: new Date(),
      comment
    })
    task.status = 'rejected'
    await task.save()

    tryAdvanceWorkflow(task._id, 'rejected')

    writeAuditLog({
      action: 'task_rejected',
      performedBy: req.user._id,
      targetEntity: `Task: ${task.title}`,
      department: req.user.department,
      ipAddress: req.ip,
      detail: `${req.user.name} rejected "${task.title}"`,
      metadata: { taskId: task._id, comment }
    })

    if (task.submittedBy) {
      createNotification({
        userId: task.submittedBy,
        title: 'Request rejected',
        message: `Your request "${task.title}" was rejected.`,
        type: 'rejection',
        taskId: task._id,
        triggeredBy: req.user._id
      })

      const submitter = await User.findById(task.submittedBy).select('name email').lean()
      if (submitter?.email) {
        sendRejectionEmail({
          to: submitter.email,
          submitterName: submitter.name,
          taskTitle: task.title,
          approverName: req.user.name,
          comment
        })
      }
    }

    return sendSuccess(res, { task: task.toObject() })
  } catch (err) {
    next(err)
  }
})

// POST /api/tasks/:id/request-changes
router.post('/:id/request-changes', protect, async (req, res, next) => {
  try {
    const { comment } = req.body || {}
    if (!comment || !String(comment).trim()) {
      return sendError(res, 'A comment is required when requesting changes', 'COMMENT_REQUIRED', 400)
    }

    const task = await Task.findById(req.params.id)
    if (!task) return sendError(res, 'Task not found', 'TASK_NOT_FOUND', 404)
    if (task.status !== 'pending') {
      return sendError(res, `Task is already ${task.status}`, 'INVALID_STATE', 400)
    }

    const denial = requireApprover(task, req.user)
    if (denial) return sendError(res, denial, 'FORBIDDEN', 403)

    task.approvalHistory.push({
      action: 'request_changes',
      performedBy: req.user._id,
      performedAt: new Date(),
      comment
    })
    // Status stays 'pending' — submitter has to act before approval can proceed.
    await task.save()

    writeAuditLog({
      action: 'request_changes',
      performedBy: req.user._id,
      targetEntity: `Task: ${task.title}`,
      department: req.user.department,
      ipAddress: req.ip,
      detail: `${req.user.name} requested changes on "${task.title}"`,
      metadata: { taskId: task._id, comment }
    })

    if (task.submittedBy) {
      createNotification({
        userId: task.submittedBy,
        title: 'Changes requested',
        message: `Changes requested on your request "${task.title}".`,
        type: 'reminder',
        taskId: task._id,
        triggeredBy: req.user._id
      })
    }

    return sendSuccess(res, { task: task.toObject() })
  } catch (err) {
    next(err)
  }
})

module.exports = router
