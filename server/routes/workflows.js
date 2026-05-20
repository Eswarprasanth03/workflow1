// M2 - Phase 2 - routes/workflows.js
// Workflow CRUD + lifecycle (publish, pause) + runtime (execute, executions).
// Reads are protected; mutations require Super Admin or Admin.

const express = require('express')

const Workflow = require('../models/Workflow')
const WorkflowExecution = require('../models/WorkflowExecution')
const { protect } = require('../middleware/auth')
const { roleGuard } = require('../middleware/roleGuard')
const { sendSuccess, sendError } = require('../utils/apiResponse')
const { triggerWorkflow } = require('../utils/workflowEngine')

const router = express.Router()

const ELEVATED = ['Super Admin', 'Admin', 'Manager']
const isElevated = (user) => ELEVATED.includes(user?.role?.name)
const isAdmin = (user) => ['Super Admin', 'Admin'].includes(user?.role?.name)

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// ---------- collection routes ----------

// GET /api/workflows
router.get('/', protect, async (req, res, next) => {
  try {
    const { status, department, search } = req.query
    const query = {}

    if (status) query.status = status
    if (department) query.department = department
    if (search) {
      const regex = new RegExp(escapeRegex(String(search).trim()), 'i')
      query.$or = [{ title: regex }, { description: regex }]
    }

    // Employees see only published; elevated roles see everything.
    if (!isAdmin(req.user)) query.status = 'published'

    const workflows = await Workflow.find(query)
      .populate('createdBy', 'name email')
      .sort({ updatedAt: -1 })
      .lean()

    return sendSuccess(res, { count: workflows.length, workflows })
  } catch (err) {
    next(err)
  }
})

// POST /api/workflows
router.post('/', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const { title, description, nodes, edges, department, linkedFormId } = req.body
    if (!title) return sendError(res, 'title is required', 'MISSING_FIELDS', 400)

    const workflow = await Workflow.create({
      title,
      description,
      nodes: Array.isArray(nodes) ? nodes : [],
      edges: Array.isArray(edges) ? edges : [],
      department,
      linkedFormId: linkedFormId || undefined,
      status: 'draft',
      createdBy: req.user._id,
      version: 1
    })

    return sendSuccess(res, { workflow: workflow.toObject() }, 201)
  } catch (err) {
    next(err)
  }
})

// ---------- /executions/:executionId (declared BEFORE /:id to avoid capture) ----------

// GET /api/workflows/executions/:executionId
router.get('/executions/:executionId', protect, async (req, res, next) => {
  try {
    const execution = await WorkflowExecution.findById(req.params.executionId)
      .populate('triggeredBy', 'name email department')
      .populate('workflowId', 'title status')
      .lean()
    if (!execution) return sendError(res, 'Execution not found', 'EXECUTION_NOT_FOUND', 404)
    return sendSuccess(res, { execution })
  } catch (err) {
    next(err)
  }
})

// ---------- single-workflow routes ----------

// GET /api/workflows/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id)
      .populate('createdBy', 'name email')
      .lean()
    if (!workflow) return sendError(res, 'Workflow not found', 'WORKFLOW_NOT_FOUND', 404)

    if (!isAdmin(req.user) && workflow.status !== 'published') {
      return sendError(res, 'Workflow not found', 'WORKFLOW_NOT_FOUND', 404)
    }

    return sendSuccess(res, { workflow })
  } catch (err) {
    next(err)
  }
})

// PUT /api/workflows/:id
router.put('/:id', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const existing = await Workflow.findById(req.params.id)
    if (!existing) return sendError(res, 'Workflow not found', 'WORKFLOW_NOT_FOUND', 404)

    const { _id, status, ...updates } = req.body

    if (existing.status === 'published') {
      // Versioning: create a new draft, leave the published one untouched.
      const newDraft = await Workflow.create({
        title: updates.title ?? existing.title,
        description: updates.description ?? existing.description,
        nodes: updates.nodes ?? existing.nodes,
        edges: updates.edges ?? existing.edges,
        department: updates.department ?? existing.department,
        linkedFormId: updates.linkedFormId ?? existing.linkedFormId,
        status: 'draft',
        createdBy: req.user._id,
        version: (existing.version || 1) + 1,
        previousVersionId: existing._id
      })
      return sendSuccess(res, { workflow: newDraft.toObject(), versioned: true })
    }

    Object.assign(existing, updates)
    await existing.save()
    return sendSuccess(res, { workflow: existing.toObject(), versioned: false })
  } catch (err) {
    next(err)
  }
})

// POST /api/workflows/:id/publish
router.post('/:id/publish', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id)
    if (!workflow) return sendError(res, 'Workflow not found', 'WORKFLOW_NOT_FOUND', 404)

    const hasStart = workflow.nodes.some(n => n.type === 'start')
    const hasEnd = workflow.nodes.some(n => n.type === 'end')
    if (!hasStart || !hasEnd) {
      return sendError(
        res,
        'Workflow must have at least one start node and one end node',
        'INVALID_WORKFLOW',
        400
      )
    }

    workflow.status = 'published'
    await workflow.save()
    return sendSuccess(res, { workflow: workflow.toObject() })
  } catch (err) {
    next(err)
  }
})

// POST /api/workflows/:id/pause
router.post('/:id/pause', protect, roleGuard('Super Admin', 'Admin'), async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id)
    if (!workflow) return sendError(res, 'Workflow not found', 'WORKFLOW_NOT_FOUND', 404)

    workflow.status = 'paused'
    await workflow.save()
    return sendSuccess(res, { workflow: workflow.toObject() })
  } catch (err) {
    next(err)
  }
})

// POST /api/workflows/:id/execute
router.post('/:id/execute', protect, async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id)
    if (!workflow) return sendError(res, 'Workflow not found', 'WORKFLOW_NOT_FOUND', 404)
    if (workflow.status !== 'published') {
      return sendError(res, `Workflow is ${workflow.status}, cannot execute`, 'WORKFLOW_NOT_PUBLISHED', 400)
    }

    const { formResponseId, variables } = req.body || {}

    const execution = await triggerWorkflow(
      workflow._id,
      formResponseId || null,
      req.user._id,
      variables || {}
    )

    return sendSuccess(res, {
      executionId: execution._id,
      status: execution.status
    }, 201)
  } catch (err) {
    next(err)
  }
})

// GET /api/workflows/:id/executions
router.get('/:id/executions', protect, roleGuard('Super Admin', 'Admin', 'Manager'), async (req, res, next) => {
  try {
    const executions = await WorkflowExecution.find({ workflowId: req.params.id })
      .populate('triggeredBy', 'name email')
      .sort({ startedAt: -1 })
      .lean()
    return sendSuccess(res, { count: executions.length, executions })
  } catch (err) {
    next(err)
  }
})

module.exports = router
