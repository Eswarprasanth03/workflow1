// M3 - Phase 2 - routes/analytics.js
// Read-only aggregate views: summary, completion-time, sla-breaches,
// approval-rate, department-kpis. All protected for Manager+ roles.

const express = require('express')

const Task = require('../models/Task')
const Form = require('../models/Form')
const WorkflowExecution = require('../models/WorkflowExecution')
const { protect } = require('../middleware/auth')
const { roleGuard } = require('../middleware/roleGuard')
const { sendSuccess } = require('../utils/apiResponse')

const router = express.Router()

router.use(protect, roleGuard('Super Admin', 'Admin', 'Manager'))

const STATUS_COLOR = {
  approved: '#22c55e',
  rejected: '#ef4444',
  escalated: '#f97316',
  pending: '#94a3b8',
  completed: '#0ea5e9'
}
const STATUS_LABEL = {
  approved: 'Approved',
  rejected: 'Rejected',
  escalated: 'Escalated',
  pending: 'Pending',
  completed: 'Completed'
}

const parseBoundary = (input, end = false) => {
  if (!input) return null
  const d = new Date(input)
  if (isNaN(d.getTime())) return null
  if (end) d.setUTCHours(23, 59, 59, 999)
  else d.setUTCHours(0, 0, 0, 0)
  return d
}

const buildDateFilter = (req) => {
  const fromDate = parseBoundary(req.query.from, false)
  const toDate = parseBoundary(req.query.to, true)
  const filter = {}
  if (fromDate || toDate) {
    filter.createdAt = {}
    if (fromDate) filter.createdAt.$gte = fromDate
    if (toDate) filter.createdAt.$lte = toDate
  }
  return filter
}

// GET /api/analytics/summary
router.get('/summary', async (req, res, next) => {
  try {
    const dateFilter = buildDateFilter(req)

    const [
      totalExecutions,
      runningExecutions,
      completedExecutions,
      pendingTasks,
      totalForms,
      approvalAgg
    ] = await Promise.all([
      WorkflowExecution.countDocuments(dateFilter),
      WorkflowExecution.countDocuments({ ...dateFilter, status: 'running' }),
      WorkflowExecution.countDocuments({ ...dateFilter, status: 'completed' }),
      Task.countDocuments({ ...dateFilter, status: 'pending' }),
      Form.countDocuments(),
      Task.aggregate([
        {
          $match: {
            ...dateFilter,
            status: { $in: ['approved', 'rejected'] }
          }
        },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ])

    let approved = 0
    let rejected = 0
    for (const row of approvalAgg) {
      if (row._id === 'approved') approved = row.count
      if (row._id === 'rejected') rejected = row.count
    }
    const decisionTotal = approved + rejected
    const approvalRate = decisionTotal > 0
      ? Math.round((approved / decisionTotal) * 100)
      : 0

    return sendSuccess(res, {
      summary: {
        totalExecutions,
        runningExecutions,
        completedExecutions,
        pendingTasks,
        totalForms,
        approvedTasks: approved,
        rejectedTasks: rejected,
        approvalRate
      }
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/analytics/completion-time
router.get('/completion-time', async (req, res, next) => {
  try {
    const months = Math.min(24, Math.max(1, parseInt(req.query.months) || 6))
    const cutoff = new Date()
    cutoff.setUTCMonth(cutoff.getUTCMonth() - months)
    cutoff.setUTCDate(1)
    cutoff.setUTCHours(0, 0, 0, 0)

    const rows = await WorkflowExecution.aggregate([
      {
        $match: {
          status: 'completed',
          completedAt: { $ne: null },
          createdAt: { $gte: cutoff }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          avgMs: { $avg: { $subtract: ['$completedAt', '$createdAt'] } },
          totalCompleted: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ])

    const result = rows.map(r => ({
      year: r._id.year,
      month: r._id.month,
      label: `${r._id.year}-${String(r._id.month).padStart(2, '0')}`,
      avgDays: Number(((r.avgMs || 0) / 86400000).toFixed(2)),
      totalCompleted: r.totalCompleted
    }))

    return sendSuccess(res, { series: result })
  } catch (err) {
    next(err)
  }
})

// GET /api/analytics/sla-breaches
router.get('/sla-breaches', async (req, res, next) => {
  try {
    const weeks = Math.min(52, Math.max(1, parseInt(req.query.weeks) || 8))
    const cutoff = new Date()
    cutoff.setUTCDate(cutoff.getUTCDate() - weeks * 7)
    cutoff.setUTCHours(0, 0, 0, 0)

    const rows = await Task.aggregate([
      {
        $match: {
          createdAt: { $gte: cutoff },
          dueDate: { $ne: null },
          $expr: { $gt: ['$updatedAt', '$dueDate'] }
        }
      },
      {
        $group: {
          _id: {
            year: { $isoWeekYear: '$createdAt' },
            week: { $isoWeek: '$createdAt' }
          },
          breaches: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.week': 1 } }
    ])

    const result = rows.map(r => ({
      year: r._id.year,
      week: r._id.week,
      label: `${r._id.year}-W${String(r._id.week).padStart(2, '0')}`,
      breaches: r.breaches,
      target: 5
    }))

    return sendSuccess(res, { series: result })
  } catch (err) {
    next(err)
  }
})

// GET /api/analytics/approval-rate
router.get('/approval-rate', async (req, res, next) => {
  try {
    const dateFilter = buildDateFilter(req)
    const rows = await Task.aggregate([
      { $match: dateFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])

    const result = rows.map(r => ({
      status: r._id,
      label: STATUS_LABEL[r._id] || r._id,
      count: r.count,
      color: STATUS_COLOR[r._id] || '#64748b'
    }))

    return sendSuccess(res, { distribution: result })
  } catch (err) {
    next(err)
  }
})

// GET /api/analytics/department-kpis
router.get('/department-kpis', async (req, res, next) => {
  try {
    const dateFilter = buildDateFilter(req)

    const rows = await Task.aggregate([
      { $match: dateFilter },
      {
        $lookup: {
          from: 'users',
          localField: 'submittedBy',
          foreignField: '_id',
          as: 'submitter'
        }
      },
      { $unwind: { path: '$submitter', preserveNullAndEmptyArrays: false } },
      {
        $group: {
          _id: '$submitter.department',
          totalRequests: { $sum: 1 },
          approved: {
            $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] }
          },
          rejected: {
            $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] }
          },
          escalated: {
            $sum: { $cond: [{ $eq: ['$status', 'escalated'] }, 1, 0] }
          },
          slaBreaches: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ifNull: ['$dueDate', false] },
                    { $gt: ['$updatedAt', '$dueDate'] }
                  ]
                },
                1,
                0
              ]
            }
          },
          avgCompletionMs: {
            $avg: {
              $cond: [
                { $in: ['$status', ['approved', 'rejected', 'completed']] },
                { $subtract: ['$updatedAt', '$createdAt'] },
                null
              ]
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          department: '$_id',
          totalRequests: 1,
          approved: 1,
          rejected: 1,
          escalated: 1,
          slaBreaches: 1,
          avgCompletionDays: {
            $cond: [
              { $gt: ['$avgCompletionMs', 0] },
              { $round: [{ $divide: ['$avgCompletionMs', 86400000] }, 2] },
              0
            ]
          },
          complianceRate: {
            $cond: [
              { $gt: ['$totalRequests', 0] },
              {
                $round: [
                  {
                    $multiply: [
                      {
                        $divide: [
                          { $subtract: ['$totalRequests', '$slaBreaches'] },
                          '$totalRequests'
                        ]
                      },
                      100
                    ]
                  },
                  1
                ]
              },
              0
            ]
          }
        }
      },
      { $sort: { department: 1 } }
    ])

    return sendSuccess(res, { kpis: rows })
  } catch (err) {
    next(err)
  }
})

module.exports = router
