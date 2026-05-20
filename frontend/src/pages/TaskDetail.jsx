// M3 - Phase 2 - TaskDetail.jsx - Live task + approve/reject/request-changes

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import NotificationsBell from '../components/NotificationsBell'
import { tasksStore, useTask } from '../lib/tasksStore'

const statusPill = (status) => {
  switch (status) {
    case 'Approved':  return { label: 'Approved',  cls: 'text-green-600' }
    case 'Rejected':  return { label: 'Rejected',  cls: 'text-red-600' }
    case 'Escalated': return { label: 'Escalated', cls: 'text-orange-600' }
    default:          return { label: 'Pending',   cls: 'text-orange-500' }
  }
}

function SubmissionDetails({ task }) {
  const pill = statusPill(task.status)
  return (
    <section className="bg-white border border-gray-200 rounded-lg px-6 py-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-gray-800">Submission details</h2>
        <span className={`text-xs font-medium ${pill.cls}`}>{pill.label}</span>
      </div>
      {task.submission.length === 0 ? (
        <p className="text-sm text-gray-400">No form data attached.</p>
      ) : (
        <dl className="divide-y divide-gray-100">
          {task.submission.map((row, i) => (
            <div key={`${row.label}-${i}`} className="grid grid-cols-3 gap-4 py-2.5">
              <dt className="text-sm text-gray-500">{row.label}</dt>
              <dd className="col-span-2 text-sm text-gray-800 font-medium break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

function ApprovalActions({ task, onAction, commentRef, busy, error }) {
  const [comment, setComment] = useState('')
  const isResolved = task.status !== 'Pending'

  const submit = (action) => {
    onAction(action, comment)
    setComment('')
  }

  return (
    <section className="bg-white border border-gray-200 rounded-lg px-6 py-5 mt-4">
      <h2 className="text-sm font-semibold text-gray-800 mb-3">Approval actions</h2>

      <textarea
        ref={commentRef}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional comment..."
        rows={2}
        disabled={isResolved || !!busy}
        className="w-full px-3 py-2 text-sm rounded-md border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition resize-none disabled:bg-gray-50 disabled:text-gray-400"
      />

      {error && (
        <p className="mt-2 text-xs text-red-600">{error}</p>
      )}

      <div className="grid grid-cols-3 gap-3 mt-3">
        <button
          type="button"
          disabled={isResolved || !!busy}
          onClick={() => submit('approve')}
          className="px-4 py-2 rounded-md border border-green-200 bg-green-50/40 text-green-700 hover:bg-green-50 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy === 'approve' ? 'Approving...' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={isResolved || !!busy}
          onClick={() => submit('reject')}
          className="px-4 py-2 rounded-md border border-red-200 bg-red-50/40 text-red-600 hover:bg-red-50 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy === 'reject' ? 'Rejecting...' : 'Reject'}
        </button>
        <button
          type="button"
          disabled={isResolved || !!busy}
          onClick={() => submit('changes')}
          className="px-4 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy === 'changes' ? 'Sending...' : 'Request changes'}
        </button>
      </div>

      {isResolved && (
        <p className="mt-3 text-xs text-gray-400">
          This task is {task.status.toLowerCase()} — no further action needed.
        </p>
      )}
    </section>
  )
}

function ApprovalHistory({ task }) {
  return (
    <section className="bg-white border border-gray-200 rounded-lg px-5 py-4">
      <h2 className="text-sm font-semibold text-gray-800 mb-3">Approval history</h2>
      {task.history.length === 0 ? (
        <p className="text-sm text-gray-400">No history yet.</p>
      ) : (
        <ul className="space-y-3">
          {task.history.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${step.dotColor}`} />
              <div className="leading-tight">
                <p className="text-sm text-gray-800">{step.label}</p>
                <p className="text-xs text-gray-400 mt-0.5">{step.time}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function SlaStatus({ task }) {
  const { totalHours = 24, assignedHoursAgo = 0 } = task.sla || {}
  const remaining = totalHours - assignedHoursAgo
  const pct = Math.max(0, Math.min(100, (assignedHoursAgo / totalHours) * 100))
  const breached = remaining < 0 || task.slaBreached

  const remainingLabel = breached
    ? `${Math.abs(Math.round(remaining))} hours overdue`
    : `${Math.round(remaining)} hours remaining`

  const barColor = breached
    ? 'bg-red-500'
    : pct >= 75
    ? 'bg-orange-500'
    : 'bg-green-500'

  return (
    <section className="bg-white border border-gray-200 rounded-lg px-5 py-4">
      <h2 className="text-sm font-semibold text-gray-800 mb-3">SLA status</h2>
      <p className={`text-sm font-medium ${breached ? 'text-red-600' : 'text-gray-800'}`}>
        {remainingLabel}
      </p>
      <div className="mt-2 h-1.5 rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full ${barColor} transition-all`} style={{ width: `${Math.max(8, pct)}%` }} />
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Assigned {assignedHoursAgo}h ago · {totalHours}h SLA
      </p>
    </section>
  )
}

function TaskDetail() {
  const { id } = useParams()
  const task = useTask(id)
  const navigate = useNavigate()
  const commentRef = useRef(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (id) {
      tasksStore.loadOne(id)
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false))
    }
  }, [id])

  const pageTitle = useMemo(() => {
    if (!task) return ''
    return `${task.subject} — ${task.requester}`
  }, [task])

  if (loading && !task) {
    return (
      <div className="min-h-screen flex bg-gray-50 text-gray-800">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-gray-500">Loading task...</p>
        </div>
      </div>
    )
  }

  if (!task) {
    return (
      <div className="min-h-screen flex bg-gray-50 text-gray-800">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-sm text-gray-500">{error || 'Task not found.'}</p>
            <Link to="/tasks" className="mt-2 inline-block text-sm text-indigo-600 hover:text-indigo-700 font-medium">
              Back to inbox
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const handleAction = async (action, comment) => {
    setBusy(action)
    setError('')
    try {
      if (action === 'approve')  await tasksStore.approve(task.id, comment)
      if (action === 'reject')   await tasksStore.reject(task.id, comment)
      if (action === 'changes')  await tasksStore.requestChanges(task.id, comment)
      if (action !== 'changes') {
        setTimeout(() => navigate('/tasks'), 600)
      }
    } catch (err) {
      setError(err.message || 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  const focusComment = () => {
    commentRef.current?.focus()
    commentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="min-h-screen flex bg-gray-50 text-gray-800">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 px-8 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate('/tasks')}
              className="w-8 h-8 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 flex items-center justify-center transition"
              title="Back to inbox"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base font-semibold text-gray-900 truncate">{pageTitle}</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={focusComment}
              className="px-3 py-1.5 rounded-md border border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700 transition"
            >
              Comment
            </button>
            <NotificationsBell />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-8 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-0">
              <SubmissionDetails task={task} />
              <ApprovalActions
                task={task}
                onAction={handleAction}
                commentRef={commentRef}
                busy={busy}
                error={error}
              />
            </div>

            <aside className="space-y-4">
              <ApprovalHistory task={task} />
              <SlaStatus task={task} />
            </aside>
          </div>
        </main>
      </div>
    </div>
  )
}

export default TaskDetail
