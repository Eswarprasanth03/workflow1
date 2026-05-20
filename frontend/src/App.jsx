// Shared - Phase 2 - App.jsx - Routes + auth guards

import React, { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { authStore, useUser } from './utils/auth'
import { getToken } from './utils/api'

import Register from './pages/Register'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import AdminPanel from './pages/AdminPanel'
import Workflows from './pages/Workflows'
import NewWorkflow from './pages/NewWorkflow'
import Forms from './pages/Forms'
import NewForm from './pages/NewForm'
import TaskInbox from './pages/TaskInbox'
import TaskDetail from './pages/TaskDetail'
import Analytics from './pages/Analytics'
import AuditLog from './pages/AuditLog'
import Notifications from './pages/Notifications'

function RequireAuth({ children }) {
  const user = useUser()
  const location = useLocation()
  const token = getToken()
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return children
}

function PublicOnly({ children }) {
  const user = useUser()
  const token = getToken()
  if (token && user) {
    return <Navigate to="/dashboard" replace />
  }
  return children
}

function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // On boot, if we have a token try to refresh user info. This kicks invalid
    // tokens out via the /api wrapper's 401 redirect.
    const token = getToken()
    if (token) {
      authStore.refresh().finally(() => setReady(true))
    } else {
      setReady(true)
    }
  }, [])

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-sm text-gray-500">Loading FlowSphere...</div>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/login"    element={<PublicOnly><Login /></PublicOnly>} />

        <Route path="/dashboard"     element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/forms"         element={<RequireAuth><Forms /></RequireAuth>} />
        <Route path="/forms/new"     element={<RequireAuth><NewForm /></RequireAuth>} />
        <Route path="/tasks"         element={<RequireAuth><TaskInbox /></RequireAuth>} />
        <Route path="/tasks/:id"     element={<RequireAuth><TaskDetail /></RequireAuth>} />
        <Route path="/analytics"     element={<RequireAuth><Analytics /></RequireAuth>} />
        <Route path="/audit-log"     element={<RequireAuth><AuditLog /></RequireAuth>} />
        <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
        <Route path="/workflows"     element={<RequireAuth><Workflows /></RequireAuth>} />
        <Route path="/workflows/new" element={<RequireAuth><NewWorkflow /></RequireAuth>} />
        <Route path="/admin"         element={<RequireAuth><AdminPanel /></RequireAuth>} />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
