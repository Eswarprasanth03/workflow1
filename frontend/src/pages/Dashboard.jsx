// Shared - Phase 2 - Dashboard.jsx - Live KPIs from /api/analytics/summary
// Recent activity feed comes from /api/audit-logs.

import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import NotificationsBell from '../components/NotificationsBell'
import { api } from '../utils/api'
import { useUser } from '../utils/auth'
import { useWorkflows } from '../lib/workflowsStore'
import { useTasks } from '../lib/tasksStore'
import { relativeTime } from '../utils/adapters'

const ACTION_LABEL = {
  task_approved: 'approved',
  task_rejected: 'rejected',
  task_escalated: 'escalated',
  task_assigned: 'assigned',
  workflow_completed: 'completed',
  workflow_triggered: 'triggered',
  form_submitted: 'submitted',
  form_created: 'created',
  form_published: 'published',
  workflow_created: 'created',
  workflow_published: 'published'
}

const ACTION_DOT = {
  task_approved: 'bg-green-200',
  task_rejected: 'bg-red-200',
  task_escalated: 'bg-orange-200',
  workflow_completed: 'bg-blue-200',
  form_submitted: 'bg-indigo-200'
}

function Dashboard() {
  const navigate = useNavigate()
  const user = useUser()
  const workflows = useWorkflows()
  const tasks = useTasks()
  const [summary, setSummary] = useState(null)
  const [activity, setActivity] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/api/analytics/summary')
      .then((data) => setSummary(data.summary || data))
      .catch((e) => {
        // Managers+ only — fall back to client-side numbers
        if (e.status !== 403) setError(e.message)
      })
    api.get('/api/audit-logs?limit=5&page=1')
      .then((data) => setActivity(data.logs || []))
      .catch(() => { /* Manager+ — ignore for employees */ })
  }, [])

  const stats = useMemo(() => {
    const activeWorkflows = workflows.filter((w) => w.status === 'Active').length
    const pendingApprovals = summary?.pendingApprovals ?? tasks.filter((t) => t.status === 'Pending').length
    const slaBreaches = summary?.slaBreaches ?? tasks.filter((t) => t.slaBreached || t.status === 'Escalated').length
    const completedToday = summary?.completedToday ?? tasks.filter((t) => t.status === 'Approved').length

    return [
      { label: 'Pending Approvals', value: pendingApprovals, trend: summary?.pendingTrend || 'across your queue', valueClass: 'text-orange-500' },
      { label: 'Active Workflows',  value: summary?.activeWorkflows ?? activeWorkflows, trend: `${workflows.length} total · ${workflows.length - activeWorkflows} draft`, valueClass: 'text-blue-500' },
      { label: 'Completed Today',   value: completedToday, trend: summary?.completedTrend || 'updated live', valueClass: 'text-green-500' },
      { label: 'SLA Breaches',      value: slaBreaches, trend: summary?.slaTrend || 'last 7 days', valueClass: 'text-red-500' }
    ]
  }, [workflows, tasks, summary])

  const feed = useMemo(() => {
    if (activity.length === 0) {
      return workflows.slice(0, 5).map((w) => ({
        title: w.name,
        detail: `workflow created · ${w.category}`,
        time: relativeTime(w.createdAt),
        dot: 'bg-indigo-200'
      }))
    }
    return activity.map((log) => ({
      title: log.targetEntity || ACTION_LABEL[log.action] || log.action,
      detail: `${ACTION_LABEL[log.action] || log.action} by ${log.userId?.name || 'system'}${log.details ? ` — ${log.details.split('\n')[0].slice(0, 80)}` : ''}`,
      time: relativeTime(log.createdAt),
      dot: ACTION_DOT[log.action] || 'bg-gray-200'
    }))
  }, [activity, workflows])

  return (
    <div className="min-h-screen flex bg-gray-50 text-gray-800">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 px-6 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-gray-800">Dashboard</h1>
            {user && <p className="text-xs text-gray-500">Welcome back, {user.name.split(' ')[0]}</p>}
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search..."
                className="pl-9 pr-3 py-2 w-56 text-sm rounded-md border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
              />
            </div>
            <NotificationsBell />
            <button
              onClick={() => navigate('/workflows/new')}
              className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm transition"
            >
              New workflow
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">
          {error && (
            <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {stats.map((s) => (
              <div key={s.label} className="bg-white border border-gray-200 rounded-lg p-5 hover:shadow-sm transition">
                <p className="text-[11px] font-semibold tracking-wider text-gray-400 uppercase">{s.label}</p>
                <p className={`mt-2 text-3xl font-bold ${s.valueClass}`}>{s.value}</p>
                <p className="mt-1 text-xs text-gray-500">{s.trend}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-lg">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-800">Recent activity</h2>
                <button onClick={() => navigate('/audit-log')} className="text-sm text-blue-600 hover:text-blue-800">View all</button>
              </div>
              <ul className="divide-y divide-gray-100">
                {feed.length === 0 ? (
                  <li className="px-5 py-6 text-sm text-gray-400 text-center">No activity yet.</li>
                ) : feed.map((a, i) => (
                  <li key={`${a.title}-${i}`} className="px-5 py-3 flex items-start gap-3">
                    <span className={`mt-1.5 w-2.5 h-2.5 rounded-full flex-shrink-0 ${a.dot}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800">
                        <span className="font-semibold">{a.title}</span>{' '}
                        <span className="text-gray-600">{a.detail}</span>
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">{a.time}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg">
              <div className="px-5 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-800">Quick actions</h2>
              </div>
              <ul className="p-3 space-y-2">
                {[
                  { title: 'Design workflow',    subtitle: 'Launch the 4-step wizard',  onClick: () => navigate('/workflows/new') },
                  { title: 'View all workflows', subtitle: 'Manage active & draft flows', onClick: () => navigate('/workflows') },
                  { title: 'Open task inbox',    subtitle: 'Review pending approvals',    onClick: () => navigate('/tasks') },
                  { title: 'Manage users',       subtitle: 'Roles & permissions',         onClick: () => navigate('/admin') }
                ].map((q) => (
                  <li key={q.title}>
                    <button
                      onClick={q.onClick}
                      className="w-full text-left px-3 py-2.5 rounded-md border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition"
                    >
                      <p className="text-sm font-medium text-gray-800">{q.title}</p>
                      <p className="text-xs text-gray-500">{q.subtitle}</p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

export default Dashboard
