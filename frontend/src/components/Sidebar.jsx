// Shared - Phase 2 - Sidebar.jsx - Uses live user + tasks data

import React, { useMemo } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTasks } from '../lib/tasksStore'
import { useUnreadCount } from '../lib/notificationsStore'
import { authStore, useUser, initials, ROLE_LABELS } from '../utils/auth'

const navSections = [
  {
    label: 'MAIN',
    items: [
      { key: 'dashboard', label: 'Dashboard',  to: '/dashboard' },
      { key: 'forms',     label: 'Forms',      to: '/forms' },
      { key: 'workflows', label: 'Workflows',  to: '/workflows' },
      { key: 'tasks',     label: 'Task Inbox', to: '/tasks' }
    ]
  },
  {
    label: 'REPORTS',
    items: [
      { key: 'analytics', label: 'Analytics', to: '/analytics' },
      { key: 'audit',     label: 'Audit log', to: '/audit-log' }
    ]
  },
  {
    label: 'SETTINGS',
    items: [{ key: 'admin', label: 'Admin Panel', to: '/admin' }]
  }
]

function Sidebar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const tasks = useTasks()
  const unread = useUnreadCount()
  const user = useUser()

  const pendingCount = useMemo(
    () => tasks.filter((t) => t.status === 'Pending').length,
    [tasks]
  )

  const handleLogout = async () => {
    await authStore.logout()
    navigate('/login')
  }

  const displayName = user?.name || 'Guest'
  const roleLabel = user?.role?.name ? (ROLE_LABELS[user.role.name] || user.role.name) : 'Sign in to continue'
  const dept = user?.department || ''

  return (
    <aside className="w-60 bg-white border-r border-gray-200 flex flex-col">
      <div className="h-16 px-5 flex items-center gap-2 border-b border-gray-200">
        <div className="w-7 h-7 rounded-md bg-indigo-600 flex items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h7" />
          </svg>
        </div>
        <span className="font-semibold text-gray-800">FlowSphere</span>
      </div>

      <nav className="flex-1 px-3 py-4 overflow-y-auto">
        {navSections.map((section) => (
          <div key={section.label} className="mb-5">
            <p className="px-2 mb-2 text-[11px] font-semibold tracking-wider text-gray-400">
              {section.label}
            </p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = pathname === item.to || pathname.startsWith(item.to + '/')
                let badge = null
                if (item.key === 'tasks' && pendingCount > 0) badge = pendingCount
                if (item.key === 'audit' && unread > 0) badge = null // unread is bell-only
                return (
                  <li key={item.key}>
                    <Link
                      to={item.to}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm transition ${
                        isActive
                          ? 'bg-blue-50 text-blue-600 font-medium'
                          : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <span>{item.label}</span>
                      {badge != null && badge > 0 && (
                        <span className="text-xs font-medium text-gray-500">{badge}</span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gray-800 text-white flex items-center justify-center text-sm font-semibold">
            {initials(displayName)}
          </div>
          <div className="leading-tight min-w-0 flex-1">
            <p className="text-sm font-medium text-gray-800 truncate">{displayName}</p>
            <p className="text-xs text-gray-500 truncate">
              {roleLabel}{dept ? ` · ${dept}` : ''}
            </p>
          </div>
        </div>
        {user && (
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full px-3 py-1.5 text-xs text-gray-600 hover:text-red-600 hover:bg-red-50 border border-gray-200 hover:border-red-200 rounded-md transition"
          >
            Sign out
          </button>
        )}
      </div>
    </aside>
  )
}

export default Sidebar
