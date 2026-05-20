import React, { useMemo, useState } from 'react'
import Sidebar from '../components/Sidebar'

const initialUsers = [
  {
    id: 1,
    initials: 'PS',
    name: 'Priya Sharma',
    email: 'priya@acme.com',
    department: 'HR',
    role: 'Manager',
    status: 'Active',
    avatarClass: 'bg-pink-100 text-pink-600',
  },
  {
    id: 2,
    initials: 'RM',
    name: 'Rohan Mehta',
    email: 'rohan@acme.com',
    department: 'Engineering',
    role: 'Employee',
    status: 'Active',
    avatarClass: 'bg-blue-100 text-blue-600',
  },
  {
    id: 3,
    initials: 'AJ',
    name: 'Anita Joshi',
    email: 'anita@acme.com',
    department: 'Finance',
    role: 'Approver',
    status: 'Active',
    avatarClass: 'bg-amber-100 text-amber-600',
  },
  {
    id: 4,
    initials: 'VR',
    name: 'Vikram Rao',
    email: 'vikram@acme.com',
    department: 'Operations',
    role: 'Admin',
    status: 'Active',
    avatarClass: 'bg-emerald-100 text-emerald-600',
  },
  {
    id: 5,
    initials: 'SP',
    name: 'Sneha Patil',
    email: 'sneha@acme.com',
    department: 'Marketing',
    role: 'Employee',
    status: 'Inactive',
    avatarClass: 'bg-purple-100 text-purple-600',
  },
]

const roleOptions = ['Admin', 'Manager', 'Approver', 'Employee']
const departmentOptions = ['HR', 'Engineering', 'Finance', 'Operations', 'Marketing']

function AdminPanel() {
  const [users, setUsers] = useState(initialUsers)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All roles')
  const [deptFilter, setDeptFilter] = useState('All departments')

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        !search.trim() ||
        u.name.toLowerCase().includes(search.toLowerCase()) ||
        u.email.toLowerCase().includes(search.toLowerCase())
      const matchesRole = roleFilter === 'All roles' || u.role === roleFilter
      const matchesDept = deptFilter === 'All departments' || u.department === deptFilter
      return matchesSearch && matchesRole && matchesDept
    })
  }, [users, search, roleFilter, deptFilter])

  const updateRole = (id, role) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)))
  }

  const toggleStatus = (id) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'Active' ? 'Inactive' : 'Active' } : u
      )
    )
  }

  const removeUser = (id) => {
    setUsers((prev) => prev.filter((u) => u.id !== id))
  }

  return (
    <div className="min-h-screen flex bg-gray-50 text-gray-800">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 px-6 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-gray-800">Admin panel</h1>
          <div className="flex items-center gap-2">
            <button className="px-3 py-2 rounded-md border border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700 transition">
              Departments
            </button>
            <button className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm transition">
              Invite user
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">
          <div className="bg-white border border-gray-200 rounded-lg">
            <div className="px-5 py-4 flex flex-col md:flex-row gap-3 md:items-center border-b border-gray-100">
              <div className="relative flex-1 max-w-xs">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search users..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-md border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
              >
                <option>All roles</option>
                {roleOptions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-md border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
              >
                <option>All departments</option>
                {departmentOptions.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-semibold tracking-wider text-gray-400 uppercase border-b border-gray-100">
                    <th className="px-5 py-3">User</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-gray-50/60 transition">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-md flex items-center justify-center text-xs font-semibold ${u.avatarClass}`}>
                            {u.initials}
                          </div>
                          <div className="leading-tight">
                            <p className="font-medium text-gray-800">{u.name}</p>
                            <p className="text-xs text-gray-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-gray-700">{u.department}</td>
                      <td className="px-5 py-4">
                        <select
                          value={u.role}
                          onChange={(e) => updateRole(u.id, e.target.value)}
                          className="px-2 py-1.5 text-sm rounded-md border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
                        >
                          {roleOptions.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium ${
                            u.status === 'Active'
                              ? 'bg-green-50 text-green-600'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleStatus(u.id)}
                            title={u.status === 'Active' ? 'Deactivate' : 'Activate'}
                            className="w-9 h-7 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-500 transition"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536M9 11l6.586-6.586a2 2 0 112.828 2.828L11.828 13.828 8 14l.172-3.828z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => removeUser(u.id)}
                            title="Remove user"
                            className="w-9 h-7 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 flex items-center justify-center text-red-500 transition"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-sm text-gray-500">
                        No users match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

export default AdminPanel
