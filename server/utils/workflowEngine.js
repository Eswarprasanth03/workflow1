// M2 - Phase 2 - utils/workflowEngine.js
// Core state machine. Walks workflow nodes one at a time, pauses on approval
// nodes (M3's approve/reject API resumes via advanceWorkflow), and writes a
// per-node executionLog. Public surface: triggerWorkflow, advanceWorkflow,
// processNode.

const WorkflowExecution = require('../models/WorkflowExecution')
const Task = require('../models/Task')
const User = require('../models/User')
const Role = require('../models/Role')

const { createNotification } = require('./createNotification')
const { writeAuditLog } = require('./writeAuditLog')
const { sendTaskAssignedEmail } = require('./emailService')

// ---------- helpers ----------

const findRoleIdByName = async (name) => {
  if (!name) return null
  const role = await Role.findOne({ name }).lean()
  return role?._id || null
}

const updateNodeLog = async (execution, nodeId, status, output = {}) => {
  const logEntry = execution.executionLog.find(l => l.nodeId === nodeId && !l.exitedAt)
  if (logEntry) {
    logEntry.status = status
    logEntry.exitedAt = new Date()
    logEntry.output = output
  }
  await execution.save()
}

const completeExecution = async (execution) => {
  execution.status = 'completed'
  execution.completedAt = new Date()
  if (execution.currentNodeId) {
    await updateNodeLog(execution, execution.currentNodeId, 'completed')
  } else {
    await execution.save()
  }

  writeAuditLog({
    action: 'workflow_completed',
    performedBy: execution.triggeredBy,
    targetEntity: `Workflow Execution #${execution._id}`,
    detail: 'Workflow completed successfully'
  })

  return { completed: true, executionId: execution._id }
}

const failExecution = async (execution, reason) => {
  execution.status = 'failed'
  execution.failedAt = new Date()
  execution.failureReason = reason
  if (execution.currentNodeId) {
    await updateNodeLog(execution, execution.currentNodeId, 'failed', { reason })
  } else {
    await execution.save()
  }

  writeAuditLog({
    action: 'workflow_failed',
    performedBy: execution.triggeredBy,
    targetEntity: `Workflow Execution #${execution._id}`,
    detail: reason
  })

  return { failed: true, reason }
}

// ---------- node handlers ----------

const handleApprovalNode = async (execution, node, workflow) => {
  let assignedTo = node.config?.approverId || null

  if (!assignedTo && node.config?.approverRole) {
    const roleId = await findRoleIdByName(node.config.approverRole)
    if (roleId) {
      const query = { role: roleId, isActive: true }
      if (execution.variables?.department) query.department = execution.variables.department
      const approver = await User.findOne(query).lean()
      assignedTo = approver?._id || null

      // No department match — relax department filter
      if (!assignedTo && query.department) {
        delete query.department
        const fallback = await User.findOne(query).lean()
        assignedTo = fallback?._id || null
      }
    }
  }

  if (!assignedTo) {
    return await failExecution(execution, `Approval node "${node.id}" has no resolvable approver`)
  }

  const slaHours = node.config?.slaHours || 48

  const task = await Task.create({
    workflowExecutionId: execution._id,
    workflowId: workflow._id,
    assignedTo,
    submittedBy: execution.triggeredBy,
    formResponseId: execution.formResponseId,
    title: `${workflow.title} — Approval Required`,
    type: workflow.department || 'General',
    status: 'pending',
    dueDate: new Date(Date.now() + slaHours * 3600000),
    currentNode: node.id,
    approvalType: node.config?.approvalType || 'sequential'
  })

  createNotification({
    userId: assignedTo,
    title: 'New approval task assigned',
    message: `You have a new task requiring your approval: ${task.title}`,
    type: 'assignment',
    taskId: task._id,
    triggeredBy: execution.triggeredBy
  })

  const approver = await User.findById(assignedTo).select('name email').lean()
  if (approver?.email) {
    sendTaskAssignedEmail({
      to: approver.email,
      assigneeName: approver.name,
      taskTitle: task.title,
      submittedBy: 'FlowSphere workflow',
      dueDate: task.dueDate
    })
  }

  execution.variables = execution.variables || {}
  execution.variables.pendingTaskId = task._id.toString()
  execution.variables.pendingNodeId = node.id
  // Mongoose Mixed type — tell it the variables object changed so the patch is persisted
  execution.markModified('variables')
  await execution.save()

  return { paused: true, taskId: task._id }
}

const handleConditionNode = async (execution, node, workflow) => {
  const {
    conditionField,
    conditionOperator,
    conditionValue,
    truePath,
    falsePath
  } = node.config || {}

  const formData = execution.variables?.formData || {}
  const fieldValue = formData[conditionField]

  let conditionMet = false
  switch (conditionOperator) {
    case 'eq':  conditionMet = String(fieldValue) === String(conditionValue); break
    case 'gt':  conditionMet = Number(fieldValue) > Number(conditionValue); break
    case 'lt':  conditionMet = Number(fieldValue) < Number(conditionValue); break
    case 'gte': conditionMet = Number(fieldValue) >= Number(conditionValue); break
    case 'lte': conditionMet = Number(fieldValue) <= Number(conditionValue); break
    case 'contains': conditionMet = String(fieldValue ?? '').includes(conditionValue); break
    default:    conditionMet = false
  }

  const nextNodeId = conditionMet ? truePath : falsePath
  await updateNodeLog(execution, node.id, 'completed', { conditionMet, nextNodeId })

  if (!nextNodeId) {
    return await failExecution(execution, `Condition node "${node.id}" has no path for outcome ${conditionMet}`)
  }
  return await processNode(execution, nextNodeId, workflow)
}

const handleNotificationNode = async (execution, node, workflow) => {
  createNotification({
    userId: execution.triggeredBy,
    title: 'Workflow update',
    message: node.config?.notificationMessage || 'Your workflow has been updated',
    type: 'assignment',
    triggeredBy: execution.triggeredBy
  })
  await updateNodeLog(execution, node.id, 'completed')
  return await processNode(execution, node.nextNode, workflow)
}

const handleTimerNode = async (execution, node, workflow) => {
  // Phase 2: skip timer instantly. Phase 3: real delay via job queue.
  console.log(`Timer node "${node.id}" skipped in Phase 2 — would wait ${node.config?.slaHours || 0}hrs`)
  await updateNodeLog(execution, node.id, 'skipped', { note: 'Timer skipped in dev' })
  return await processNode(execution, node.nextNode, workflow)
}

const handleAssignmentNode = async (execution, node, workflow) => {
  execution.variables = execution.variables || {}
  execution.variables.assignedTo = node.config?.assignTo || null
  execution.markModified('variables')
  await execution.save()
  await updateNodeLog(execution, node.id, 'completed')
  return await processNode(execution, node.nextNode, workflow)
}

// ---------- public API ----------

const processNode = async (execution, nodeId, workflow) => {
  if (!nodeId) {
    return await failExecution(execution, 'No nextNode to process')
  }

  const node = workflow.nodes.find(n => n.id === nodeId)
  if (!node) {
    return await failExecution(execution, `Node ${nodeId} not found in workflow`)
  }

  execution.currentNodeId = nodeId
  execution.executionLog.push({
    nodeId: node.id,
    nodeType: node.type,
    enteredAt: new Date(),
    status: 'in_progress'
  })
  await execution.save()

  switch (node.type) {
    case 'start':
      await updateNodeLog(execution, node.id, 'completed')
      return await processNode(execution, node.nextNode, workflow)

    case 'approval':
      return await handleApprovalNode(execution, node, workflow)

    case 'condition':
      return await handleConditionNode(execution, node, workflow)

    case 'notification':
      return await handleNotificationNode(execution, node, workflow)

    case 'timer':
      return await handleTimerNode(execution, node, workflow)

    case 'assignment':
      return await handleAssignmentNode(execution, node, workflow)

    case 'end':
      return await completeExecution(execution)

    case 'api':
    case 'document':
      // Stubbed in Phase 2 — log and skip
      console.log(`Node type "${node.type}" not implemented in Phase 2; skipping`)
      await updateNodeLog(execution, node.id, 'skipped', { note: `${node.type} not implemented` })
      return await processNode(execution, node.nextNode, workflow)

    default:
      return await failExecution(execution, `Unknown node type: ${node.type}`)
  }
}

// Called by routes/forms.js POST /:id/submit and routes/workflows.js POST /:id/execute.
const triggerWorkflow = async (workflowId, formResponseId, userId, extraVariables = {}) => {
  const Workflow = require('../models/Workflow')
  const FormResponse = require('../models/FormResponse')

  const workflow = await Workflow.findById(workflowId)
  if (!workflow) throw new Error('Workflow not found')
  if (workflow.status !== 'published') {
    throw new Error(`Workflow status is "${workflow.status}", cannot trigger`)
  }

  const startNode = workflow.nodes.find(n => n.type === 'start')
  if (!startNode) throw new Error('Workflow has no start node')

  const variables = { ...extraVariables }
  if (formResponseId) {
    const formResponse = await FormResponse.findById(formResponseId).lean()
    if (formResponse) {
      variables.formData = formResponse.formData
      // Pull submitter's department into variables so approval-by-role queries
      // can scope to the right department.
      const submitter = await User.findById(formResponse.submittedBy).select('department').lean()
      if (submitter?.department) variables.department = submitter.department
    }
  }

  const execution = await WorkflowExecution.create({
    workflowId,
    formResponseId,
    triggeredBy: userId,
    status: 'running',
    variables
  })

  writeAuditLog({
    action: 'workflow_started',
    performedBy: userId,
    targetEntity: `Workflow: ${workflow.title}`,
    detail: `Execution #${execution._id} started`,
    metadata: { workflowId, formResponseId, executionId: execution._id }
  })

  // Walk the graph. Will resolve when the engine pauses (approval node)
  // or completes / fails. Await so the caller knows the kick-off succeeded.
  await processNode(execution, startNode.nextNode, workflow)

  return execution
}

// Called by routes/tasks.js after approve / reject.
const advanceWorkflow = async (taskId, outcome = 'approved') => {
  const Workflow = require('../models/Workflow')

  const task = await Task.findById(taskId)
  if (!task) throw new Error('Task not found')

  if (!task.workflowExecutionId) {
    // Standalone task (e.g. seeded without a workflow). Nothing to advance.
    return { skipped: true, reason: 'Task has no linked execution' }
  }

  const execution = await WorkflowExecution.findById(task.workflowExecutionId)
  if (!execution) throw new Error('Execution not found')

  const workflow = await Workflow.findById(execution.workflowId)
  if (!workflow) throw new Error('Workflow not found')

  const currentNode = workflow.nodes.find(n => n.id === task.currentNode)
  if (!currentNode) {
    return await failExecution(execution, `Current node "${task.currentNode}" missing from workflow`)
  }

  if (outcome === 'rejected') {
    await updateNodeLog(execution, task.currentNode, 'completed', { outcome })
    return await failExecution(execution, `Rejected at node ${task.currentNode}`)
  }

  await updateNodeLog(execution, task.currentNode, 'completed', { outcome })

  // Clear the "paused on" pointers now that we're moving forward
  if (execution.variables?.pendingTaskId) {
    delete execution.variables.pendingTaskId
    delete execution.variables.pendingNodeId
    execution.markModified('variables')
    await execution.save()
  }

  return await processNode(execution, currentNode.nextNode, workflow)
}

module.exports = { triggerWorkflow, advanceWorkflow, processNode }
