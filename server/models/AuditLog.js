// M3 - Phase 2 - models/AuditLog.js
// Append-only record of every state-changing action across the platform.

const mongoose = require('mongoose')

const auditLogSchema = new mongoose.Schema({
  action: {
    type: String,
    enum: [
      'form_submitted',
      'task_approved',
      'task_rejected',
      'task_escalated',
      'workflow_started',
      'workflow_completed',
      'workflow_failed',
      'user_invited',
      'role_changed',
      'request_changes'
    ],
    required: true
  },
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  targetEntity: { type: String, required: true },
  department: { type: String },
  ipAddress: { type: String },
  detail: { type: String },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true })

auditLogSchema.index({ createdAt: -1 })
auditLogSchema.index({ action: 1, createdAt: -1 })
auditLogSchema.index({ performedBy: 1, createdAt: -1 })

module.exports = mongoose.model('AuditLog', auditLogSchema)
