// Shared - Phase 2 - seeds/seed.js
// Drops the database and seeds a coherent dev dataset that covers the full
// demo journey (login → submit → approval → notification → audit).
// Run with: npm run seed

const path = require('path')
const dotenv = require('dotenv')
dotenv.config({ path: path.join(__dirname, '..', '.env') })

const mongoose = require('mongoose')

const connectDB = require('../config/db')
const Role = require('../models/Role')
const User = require('../models/User')
const Form = require('../models/Form')
const FormResponse = require('../models/FormResponse')
const Workflow = require('../models/Workflow')
const WorkflowExecution = require('../models/WorkflowExecution')
const Task = require('../models/Task')
const Notification = require('../models/Notification')
const AuditLog = require('../models/AuditLog')

// ---------- helpers ----------

const log = (step, msg) => console.log(`  [${String(step).padStart(2, '0')}] ${msg}`)

const daysAgo = (n) => new Date(Date.now() - n * 86400000)
const hoursAgo = (n) => new Date(Date.now() - n * 3600000)
const hoursFromNow = (n) => new Date(Date.now() + n * 3600000)

// Patch a doc's createdAt / updatedAt so the seeded history looks realistic
// without fighting Mongoose's timestamps plugin.
const stamp = async (Model, id, createdAt, updatedAt) => {
  await Model.updateOne(
    { _id: id },
    { $set: { createdAt, updatedAt: updatedAt || createdAt } },
    { timestamps: false }
  )
}

// ---------- seed runner ----------

const seed = async () => {
  console.log('\n=== FlowSphere seed ===\n')

  await connectDB()
  log(1, 'Dropping existing database…')
  await mongoose.connection.dropDatabase()

  // ----- 1. Roles -----
  log(2, 'Creating 5 roles…')
  const roles = {
    superAdmin: await Role.create({ name: 'Super Admin', description: 'Full system access', permissions: ['*'] }),
    admin:      await Role.create({ name: 'Admin',       description: 'Manage users, forms, workflows', permissions: ['users:manage', 'forms:manage', 'workflows:manage'] }),
    manager:    await Role.create({ name: 'Manager',     description: 'Approve tasks in own department', permissions: ['tasks:approve'] }),
    employee:   await Role.create({ name: 'Employee',    description: 'Submit forms and view own tasks', permissions: ['forms:submit', 'tasks:view'] }),
    viewer:     await Role.create({ name: 'Viewer',      description: 'Read-only access', permissions: ['*:read'] })
  }

  // ----- 2. Users -----
  log(3, 'Creating users…')
  // Default demo password for ALL seeded accounts
  const PWD = 'Password123!'

  const users = {}
  users.superAdmin = await User.create({ name: 'Sarah Chen',      email: 'sarah@flowsphere.dev',    password: PWD, role: roles.superAdmin._id, department: 'IT' })
  users.admin      = await User.create({ name: 'Marcus Rivera',   email: 'marcus@flowsphere.dev',   password: PWD, role: roles.admin._id,      department: 'IT' })
  users.hrManager  = await User.create({ name: 'Priya Sharma',    email: 'priya@flowsphere.dev',    password: PWD, role: roles.manager._id,    department: 'HR' })
  users.finManager = await User.create({ name: 'James Wong',      email: 'james@flowsphere.dev',    password: PWD, role: roles.manager._id,    department: 'Finance' })
  users.itManager  = await User.create({ name: 'Lin Yuen',        email: 'lin@flowsphere.dev',      password: PWD, role: roles.manager._id,    department: 'IT' })
  users.opsManager = await User.create({ name: 'Anil Mehta',      email: 'anil@flowsphere.dev',     password: PWD, role: roles.manager._id,    department: 'Operations' })
  users.rahul      = await User.create({ name: 'Rahul Kumar',     email: 'rahul@flowsphere.dev',    password: PWD, role: roles.employee._id,   department: 'HR',        managerId: users.hrManager._id })
  users.aisha      = await User.create({ name: 'Aisha Khan',      email: 'aisha@flowsphere.dev',    password: PWD, role: roles.employee._id,   department: 'Finance',   managerId: users.finManager._id })
  users.david      = await User.create({ name: 'David Park',      email: 'david@flowsphere.dev',    password: PWD, role: roles.employee._id,   department: 'Sales' })
  users.maya       = await User.create({ name: 'Maya Patel',      email: 'maya@flowsphere.dev',     password: PWD, role: roles.employee._id,   department: 'Legal' })

  // ----- 3. Forms -----
  log(4, 'Creating 3 published forms…')
  const leaveForm = await Form.create({
    title: 'Leave Request',
    description: 'Request time off from work',
    department: 'HR',
    status: 'published',
    createdBy: users.hrManager._id,
    fields: [
      { id: 'startDate',  type: 'date',     label: 'Start date', required: true },
      { id: 'endDate',    type: 'date',     label: 'End date',   required: true },
      { id: 'leaveType',  type: 'dropdown', label: 'Leave type', required: true, options: ['Annual', 'Sick', 'Personal', 'Bereavement'] },
      { id: 'reason',     type: 'textarea', label: 'Reason',     required: false, placeholder: 'Optional context' }
    ]
  })

  const reimbursementForm = await Form.create({
    title: 'Reimbursement Request',
    description: 'Claim reimbursement for work expenses',
    department: 'Finance',
    status: 'published',
    createdBy: users.finManager._id,
    fields: [
      { id: 'amount',      type: 'text',     label: 'Amount (USD)', required: true, validation: { pattern: '^\\d+(\\.\\d{1,2})?$' } },
      { id: 'category',    type: 'dropdown', label: 'Category', required: true, options: ['Travel', 'Meals', 'Office Supplies', 'Software', 'Other'] },
      { id: 'date',        type: 'date',     label: 'Expense date', required: true },
      { id: 'description', type: 'textarea', label: 'Description', required: true }
    ]
  })

  const itAccessForm = await Form.create({
    title: 'IT Access Request',
    description: 'Request access to a system or repository',
    department: 'IT',
    status: 'published',
    createdBy: users.itManager._id,
    fields: [
      { id: 'systemName',    type: 'text',     label: 'System name',      required: true },
      { id: 'accessLevel',   type: 'dropdown', label: 'Access level',     required: true, options: ['Read-only', 'Read/Write', 'Admin'] },
      { id: 'justification', type: 'textarea', label: 'Business justification', required: true }
    ]
  })

  // ----- 4. Workflows -----
  log(5, 'Creating 2 published workflows…')
  const leaveWorkflow = await Workflow.create({
    title: 'Leave Approval Workflow',
    description: 'Single-manager approval for leave requests',
    department: 'HR',
    status: 'published',
    createdBy: users.hrManager._id,
    linkedFormId: leaveForm._id,
    nodes: [
      { id: 'start',    type: 'start',    label: 'Start',    nextNode: 'approve' },
      { id: 'approve',  type: 'approval', label: 'Manager Approval', nextNode: 'end',
        config: { approverRole: 'Manager', approvalType: 'sequential', slaHours: 48 } },
      { id: 'end',      type: 'end',      label: 'End' }
    ],
    edges: [
      { id: 'e1', source: 'start',   target: 'approve' },
      { id: 'e2', source: 'approve', target: 'end' }
    ]
  })

  const reimbursementWorkflow = await Workflow.create({
    title: 'Reimbursement Approval',
    description: 'Finance Manager approves all reimbursements (Phase 2 — no amount branching)',
    department: 'Finance',
    status: 'published',
    createdBy: users.finManager._id,
    linkedFormId: reimbursementForm._id,
    nodes: [
      { id: 'start',    type: 'start',    label: 'Start',    nextNode: 'approve' },
      { id: 'approve',  type: 'approval', label: 'Finance Approval', nextNode: 'end',
        config: { approverRole: 'Manager', approvalType: 'sequential', slaHours: 24 } },
      { id: 'end',      type: 'end',      label: 'End' }
    ],
    edges: [
      { id: 'e1', source: 'start',   target: 'approve' },
      { id: 'e2', source: 'approve', target: 'end' }
    ]
  })

  // ----- 5. Form responses -----
  log(6, 'Creating 5 form responses…')
  const fr1 = await FormResponse.create({
    formId: leaveForm._id,
    submittedBy: users.rahul._id,
    status: 'under_review',
    formData: { startDate: '2026-06-01', endDate: '2026-06-05', leaveType: 'Annual', reason: 'Family vacation' }
  })
  await stamp(FormResponse, fr1._id, hoursAgo(3))

  const fr2 = await FormResponse.create({
    formId: reimbursementForm._id,
    submittedBy: users.aisha._id,
    status: 'under_review',
    formData: { amount: '184.50', category: 'Travel', date: '2026-05-12', description: 'Taxi to client offsite' }
  })
  await stamp(FormResponse, fr2._id, hoursAgo(36))

  const fr3 = await FormResponse.create({
    formId: itAccessForm._id,
    submittedBy: users.david._id,
    status: 'submitted',
    formData: { systemName: 'analytics-dashboard', accessLevel: 'Read-only', justification: 'Sales reporting' }
  })
  await stamp(FormResponse, fr3._id, daysAgo(5))

  const fr4 = await FormResponse.create({
    formId: leaveForm._id,
    submittedBy: users.maya._id,
    status: 'approved',
    formData: { startDate: '2026-05-08', endDate: '2026-05-10', leaveType: 'Personal', reason: 'Wedding' }
  })
  await stamp(FormResponse, fr4._id, daysAgo(10), daysAgo(7))

  const fr5 = await FormResponse.create({
    formId: leaveForm._id,
    submittedBy: users.david._id,
    status: 'under_review',
    formData: { startDate: '2026-05-25', endDate: '2026-05-27', leaveType: 'Sick', reason: 'Recovering from flu' }
  })
  await stamp(FormResponse, fr5._id, hoursAgo(20))

  // ----- 6. Workflow executions -----
  log(7, 'Creating 3 workflow executions (2 running, 1 completed)…')
  const exec1 = await WorkflowExecution.create({
    workflowId: leaveWorkflow._id,
    formResponseId: fr1._id,
    triggeredBy: users.rahul._id,
    status: 'running',
    currentNodeId: 'approve',
    variables: { department: 'HR', formData: fr1.formData, pendingNodeId: 'approve' },
    executionLog: [
      { nodeId: 'start',   nodeType: 'start',    enteredAt: hoursAgo(3), exitedAt: hoursAgo(3), status: 'completed' },
      { nodeId: 'approve', nodeType: 'approval', enteredAt: hoursAgo(3), status: 'in_progress' }
    ]
  })
  await stamp(WorkflowExecution, exec1._id, hoursAgo(3))

  const exec2 = await WorkflowExecution.create({
    workflowId: reimbursementWorkflow._id,
    formResponseId: fr2._id,
    triggeredBy: users.aisha._id,
    status: 'running',
    currentNodeId: 'approve',
    variables: { department: 'Finance', formData: fr2.formData, pendingNodeId: 'approve' },
    executionLog: [
      { nodeId: 'start',   nodeType: 'start',    enteredAt: hoursAgo(36), exitedAt: hoursAgo(36), status: 'completed' },
      { nodeId: 'approve', nodeType: 'approval', enteredAt: hoursAgo(36), status: 'in_progress' }
    ]
  })
  await stamp(WorkflowExecution, exec2._id, hoursAgo(36))

  const exec3 = await WorkflowExecution.create({
    workflowId: leaveWorkflow._id,
    formResponseId: fr4._id,
    triggeredBy: users.maya._id,
    status: 'completed',
    currentNodeId: 'end',
    completedAt: daysAgo(7),
    variables: { department: 'Legal', formData: fr4.formData },
    executionLog: [
      { nodeId: 'start',   nodeType: 'start',    enteredAt: daysAgo(10), exitedAt: daysAgo(10), status: 'completed' },
      { nodeId: 'approve', nodeType: 'approval', enteredAt: daysAgo(10), exitedAt: daysAgo(7),  status: 'completed', output: { outcome: 'approved' } },
      { nodeId: 'end',     nodeType: 'end',      enteredAt: daysAgo(7),  exitedAt: daysAgo(7),  status: 'completed' }
    ]
  })
  await stamp(WorkflowExecution, exec3._id, daysAgo(10), daysAgo(7))

  // ----- 7. Tasks -----
  log(8, 'Creating 4 tasks (2 pending, 1 approved, 1 escalated)…')

  // Task 1: pending — Rahul's leave, assigned to Priya
  const task1 = await Task.create({
    workflowExecutionId: exec1._id,
    workflowId: leaveWorkflow._id,
    assignedTo: users.hrManager._id,
    submittedBy: users.rahul._id,
    formResponseId: fr1._id,
    title: 'Leave Approval Workflow — Approval Required',
    type: 'HR',
    status: 'pending',
    dueDate: hoursFromNow(45),
    currentNode: 'approve',
    approvalHistory: [
      { action: 'submitted', performedBy: users.rahul._id, performedAt: hoursAgo(3) }
    ]
  })
  await stamp(Task, task1._id, hoursAgo(3))

  // Task 2: pending — standalone HR task (no workflow execution), assigned to Priya
  const task2 = await Task.create({
    assignedTo: users.hrManager._id,
    submittedBy: users.david._id,
    formResponseId: fr5._id,
    title: 'Onboarding equipment confirmation',
    type: 'HR',
    status: 'pending',
    dueDate: hoursFromNow(60),
    approvalHistory: [
      { action: 'submitted', performedBy: users.david._id, performedAt: hoursAgo(20) }
    ]
  })
  await stamp(Task, task2._id, hoursAgo(20))

  // Task 3: approved — Maya's historical leave request
  const task3 = await Task.create({
    workflowExecutionId: exec3._id,
    workflowId: leaveWorkflow._id,
    assignedTo: users.hrManager._id,
    submittedBy: users.maya._id,
    formResponseId: fr4._id,
    title: 'Leave Approval Workflow — Approval Required',
    type: 'HR',
    status: 'approved',
    dueDate: daysAgo(8),
    currentNode: 'approve',
    approvalHistory: [
      { action: 'submitted', performedBy: users.maya._id, performedAt: daysAgo(10) },
      { action: 'approved',  performedBy: users.hrManager._id, performedAt: daysAgo(7), comment: 'Approved — enjoy the wedding!' }
    ]
  })
  await stamp(Task, task3._id, daysAgo(10), daysAgo(7))

  // Task 4: escalated — Aisha's reimbursement, was James's, escalated to Marcus
  const task4 = await Task.create({
    workflowExecutionId: exec2._id,
    workflowId: reimbursementWorkflow._id,
    assignedTo: users.finManager._id,
    submittedBy: users.aisha._id,
    formResponseId: fr2._id,
    title: 'Reimbursement Approval — Approval Required',
    type: 'Finance',
    status: 'escalated',
    dueDate: hoursAgo(12),
    currentNode: 'approve',
    isEscalated: true,
    escalationLevel: 1,
    approvalHistory: [
      { action: 'submitted', performedBy: users.aisha._id,   performedAt: hoursAgo(36) },
      { action: 'escalated', performedBy: users.admin._id,   performedAt: hoursAgo(2), comment: 'Auto-escalated by system due to SLA breach' }
    ]
  })
  await stamp(Task, task4._id, hoursAgo(36), hoursAgo(2))

  // ----- 8. Notifications -----
  log(9, 'Creating 6 notifications…')
  const n1 = await Notification.create({ userId: users.hrManager._id,  triggeredBy: users.rahul._id,   taskId: task1._id, title: 'New approval task assigned', message: `You have a new task requiring your approval: ${task1.title}`,  type: 'assignment', isRead: false })
  await stamp(Notification, n1._id, hoursAgo(3))

  const n2 = await Notification.create({ userId: users.hrManager._id,  triggeredBy: users.david._id,   taskId: task2._id, title: 'New approval task assigned', message: `You have a new task requiring your approval: ${task2.title}`,  type: 'assignment', isRead: false })
  await stamp(Notification, n2._id, hoursAgo(20))

  const n3 = await Notification.create({ userId: users.finManager._id, triggeredBy: users.aisha._id,   taskId: task4._id, title: 'New approval task assigned', message: 'You have a new task requiring your approval: Reimbursement Approval', type: 'assignment', isRead: true })
  await stamp(Notification, n3._id, hoursAgo(36))

  const n4 = await Notification.create({ userId: users.admin._id,      triggeredBy: users.aisha._id,   taskId: task4._id, title: 'Task escalated to you',     message: `Task "${task4.title}" is 12hrs overdue and has been escalated to you.`, type: 'escalation', isRead: false })
  await stamp(Notification, n4._id, hoursAgo(2))

  const n5 = await Notification.create({ userId: users.maya._id,       triggeredBy: users.hrManager._id, taskId: task3._id, title: 'Request approved',        message: 'Your request "Leave Approval Workflow — Approval Required" has been approved.', type: 'approval', isRead: true })
  await stamp(Notification, n5._id, daysAgo(7))

  const n6 = await Notification.create({ userId: users.rahul._id,      triggeredBy: users.hrManager._id, title: 'Reminder', message: 'Don\'t forget to submit your timesheet by Friday.', type: 'reminder', isRead: false })
  await stamp(Notification, n6._id, hoursAgo(8))

  // ----- 9. Audit logs -----
  log(10, 'Creating 10 audit log entries…')
  const auditEntries = [
    { action: 'form_submitted',     performedBy: users.maya._id,     targetEntity: 'Form: Leave Request',                            department: 'Legal',   detail: 'Maya Patel submitted "Leave Request"',                              metadata: { formResponseId: fr4._id },                  when: daysAgo(10) },
    { action: 'workflow_started',   performedBy: users.maya._id,     targetEntity: 'Workflow: Leave Approval Workflow',              department: 'Legal',   detail: `Execution #${exec3._id} started`,                                   metadata: { executionId: exec3._id },                   when: daysAgo(10) },
    { action: 'task_approved',      performedBy: users.hrManager._id, targetEntity: `Task: ${task3.title}`,                          department: 'HR',      detail: `Priya Sharma approved "${task3.title}"`,                            metadata: { taskId: task3._id },                        when: daysAgo(7) },
    { action: 'workflow_completed', performedBy: users.maya._id,     targetEntity: `Workflow Execution #${exec3._id}`,               department: 'Legal',   detail: 'Workflow completed successfully',                                   metadata: { executionId: exec3._id },                   when: daysAgo(7) },
    { action: 'user_invited',       performedBy: users.superAdmin._id, targetEntity: 'User: David Park',                             department: 'Sales',   detail: 'Sarah Chen invited David Park (david@flowsphere.dev)',              metadata: { newUserId: users.david._id, role: 'Employee' }, when: daysAgo(6) },
    { action: 'form_submitted',     performedBy: users.aisha._id,    targetEntity: 'Form: Reimbursement Request',                    department: 'Finance', detail: 'Aisha Khan submitted "Reimbursement Request"',                      metadata: { formResponseId: fr2._id },                  when: hoursAgo(36) },
    { action: 'workflow_started',   performedBy: users.aisha._id,    targetEntity: 'Workflow: Reimbursement Approval',               department: 'Finance', detail: `Execution #${exec2._id} started`,                                   metadata: { executionId: exec2._id },                   when: hoursAgo(36) },
    { action: 'role_changed',       performedBy: users.superAdmin._id, targetEntity: 'User: Lin Yuen',                               department: 'IT',      detail: 'Sarah Chen changed Lin Yuen\'s role from Employee to Manager',      metadata: { previousRole: 'Employee', newRole: 'Manager' }, when: daysAgo(4) },
    { action: 'task_escalated',     performedBy: users.aisha._id,    targetEntity: `Task: ${task4.title}`,                           department: 'Finance', detail: 'Auto-escalated after 12 hours overdue',                             metadata: { taskId: task4._id, escalationLevel: 1, hoursOverdue: 12, escalatedTo: users.admin._id }, when: hoursAgo(2) },
    { action: 'form_submitted',     performedBy: users.rahul._id,    targetEntity: 'Form: Leave Request',                            department: 'HR',      detail: 'Rahul Kumar submitted "Leave Request"',                             metadata: { formResponseId: fr1._id },                  when: hoursAgo(3) }
  ]

  for (const e of auditEntries) {
    const { when, ...payload } = e
    const doc = await AuditLog.create(payload)
    await stamp(AuditLog, doc._id, when)
  }

  // ----- Summary -----
  console.log('\n=== Seed complete ===')
  console.log(`  Roles:               ${await Role.countDocuments()}`)
  console.log(`  Users:               ${await User.countDocuments()}`)
  console.log(`  Forms:               ${await Form.countDocuments()}`)
  console.log(`  FormResponses:       ${await FormResponse.countDocuments()}`)
  console.log(`  Workflows:           ${await Workflow.countDocuments()}`)
  console.log(`  WorkflowExecutions:  ${await WorkflowExecution.countDocuments()}`)
  console.log(`  Tasks:               ${await Task.countDocuments()}`)
  console.log(`  Notifications:       ${await Notification.countDocuments()}`)
  console.log(`  AuditLogs:           ${await AuditLog.countDocuments()}`)

  console.log('\n=== Demo accounts (password: Password123!) ===')
  console.log('  sarah@flowsphere.dev    Super Admin (IT)')
  console.log('  marcus@flowsphere.dev   Admin (IT)')
  console.log('  priya@flowsphere.dev    Manager (HR)        <- has 2 pending approvals')
  console.log('  james@flowsphere.dev    Manager (Finance)')
  console.log('  rahul@flowsphere.dev    Employee (HR)       <- submitted Leave Request')
  console.log('  aisha@flowsphere.dev    Employee (Finance)  <- escalated reimbursement')
  console.log('')
}

seed()
  .then(async () => {
    await mongoose.connection.close()
    process.exit(0)
  })
  .catch(async (err) => {
    console.error('Seed failed:', err)
    await mongoose.connection.close().catch(() => {})
    process.exit(1)
  })
