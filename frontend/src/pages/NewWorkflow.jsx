import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { workflowsStore } from '../lib/workflowsStore'
import NodeTypesSidebar from './WorkflowCanvas/NodeTypesSidebar'
import WorkflowEditor from './WorkflowCanvas/WorkflowEditor'
import NodeConfig from './WorkflowCanvas/NodeConfig'
import { NODE_DEFAULTS, NODE_STYLES, createNodeId } from './WorkflowCanvas/nodeStyles'

const STEPS = [
  { id: 1, label: 'Choose template' },
  { id: 2, label: 'Build workflow' },
  { id: 3, label: 'Settings & triggers' },
  { id: 4, label: 'Review & publish' },
]

const TEMPLATES = [
  {
    id: 'leave',
    title: 'Leave approval',
    subtitle: 'Employee → Manager → HR two-step leave flow',
    iconClass: 'bg-blue-50 text-blue-600',
    defaults: {
      name: 'Leave Approval Workflow',
      category: 'HR Processes',
      description: 'Two-step leave request flow with manager and HR approval gates.',
      linkedForm: 'Leave Request Form (published)',
      nodes: [
        { id: 'n1', type: 'start', title: 'Form submitted', subtitle: 'Start trigger', x: 300, y: 20 },
        { id: 'n2', type: 'approval', title: 'Manager review', subtitle: 'Approval node · 24h SLA', x: 300, y: 120, approver: 'Direct manager', slaValue: 24, slaUnit: 'Hours', onBreach: 'Escalate to admin', sequential: true },
        { id: 'n3', type: 'condition', title: 'Decision', subtitle: 'Approved / Rejected', x: 300, y: 230, branches: ['Approved', 'Rejected'] },
        { id: 'n4', type: 'notify', title: 'Notify reject', subtitle: 'Email + in-app', x: 110, y: 340, channels: ['Email', 'In-app'] },
        { id: 'n5', type: 'approval', title: 'HR approval', subtitle: 'Approval node · 48h SLA', x: 470, y: 340, approver: 'HR manager', slaValue: 48, slaUnit: 'Hours', onBreach: 'Escalate to admin' },
        { id: 'n6', type: 'end', title: 'Approved', subtitle: 'Generate PDF', x: 470, y: 440 },
      ],
      connections: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4', dashed: true },
        { from: 'n3', to: 'n5' },
        { from: 'n5', to: 'n6' },
      ],
    },
  },
  {
    id: 'expense',
    title: 'Expense reimbursement',
    subtitle: 'Submit receipts, manager sign-off, finance payout',
    iconClass: 'bg-emerald-50 text-emerald-600',
    defaults: {
      name: 'Expense Reimbursement',
      category: 'Finance',
      description: 'Receipt submission → manager approval → finance payout.',
      linkedForm: 'Expense Claim Form',
      nodes: [
        { id: 'n1', type: 'start', title: 'Form submitted', subtitle: 'Start trigger', x: 300, y: 20 },
        { id: 'n2', type: 'approval', title: 'Manager sign-off', subtitle: 'Approval node · 24h SLA', x: 300, y: 130, approver: 'Direct manager', slaValue: 24, slaUnit: 'Hours' },
        { id: 'n3', type: 'approval', title: 'Finance payout', subtitle: 'Approval node · 48h SLA', x: 300, y: 240, approver: 'Department head', slaValue: 48, slaUnit: 'Hours' },
        { id: 'n4', type: 'end', title: 'Reimbursed', subtitle: 'Generate PDF', x: 300, y: 350 },
      ],
      connections: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4' },
      ],
    },
  },
  {
    id: 'it',
    title: 'IT access request',
    subtitle: 'Software / hardware provisioning approval',
    iconClass: 'bg-purple-50 text-purple-600',
    defaults: {
      name: 'IT Access Request',
      category: 'IT',
      description: 'Software / hardware provisioning approval flow.',
      linkedForm: 'Access Request Form',
      nodes: [
        { id: 'n1', type: 'start', title: 'Form submitted', subtitle: 'Start trigger', x: 300, y: 20 },
        { id: 'n2', type: 'approval', title: 'Manager approval', subtitle: 'Approval node · 24h SLA', x: 300, y: 130, approver: 'Direct manager', slaValue: 24, slaUnit: 'Hours' },
        { id: 'n3', type: 'approval', title: 'IT provisioning', subtitle: 'Approval node · 24h SLA', x: 300, y: 240, approver: 'Department head', slaValue: 24, slaUnit: 'Hours' },
        { id: 'n4', type: 'notify', title: 'Notify requester', subtitle: 'Email + in-app', x: 300, y: 350, channels: ['Email', 'In-app'] },
        { id: 'n5', type: 'end', title: 'Access granted', subtitle: 'Finish', x: 300, y: 450 },
      ],
      connections: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4' },
        { from: 'n4', to: 'n5' },
      ],
    },
  },
  {
    id: 'po',
    title: 'Purchase order',
    subtitle: 'Multi-tier PO approval with CFO escalation',
    iconClass: 'bg-amber-50 text-amber-600',
    defaults: {
      name: 'Purchase Order',
      category: 'Procurement',
      description: 'Multi-tier PO approval with CFO escalation over $10k.',
      linkedForm: 'PO Request Form',
      nodes: [
        { id: 'n1', type: 'start', title: 'PO submitted', subtitle: 'Start trigger', x: 300, y: 20 },
        { id: 'n2', type: 'approval', title: 'Dept head approval', subtitle: 'Approval node · 24h SLA', x: 300, y: 130, approver: 'Department head', slaValue: 24, slaUnit: 'Hours' },
        { id: 'n3', type: 'condition', title: 'Amount > $10k?', subtitle: 'Branch logic', x: 300, y: 240, branches: ['Yes', 'No'] },
        { id: 'n4', type: 'approval', title: 'CFO approval', subtitle: 'Approval node · 48h SLA', x: 470, y: 350, approver: 'CEO', slaValue: 48, slaUnit: 'Hours' },
        { id: 'n5', type: 'end', title: 'PO issued', subtitle: 'Generate PDF', x: 300, y: 460 },
      ],
      connections: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4' },
        { from: 'n3', to: 'n5', dashed: true },
        { from: 'n4', to: 'n5' },
      ],
    },
  },
  {
    id: 'onboarding',
    title: 'Onboarding checklist',
    subtitle: 'New hire document collection and sign-offs',
    iconClass: 'bg-pink-50 text-pink-600',
    defaults: {
      name: 'Onboarding Checklist',
      category: 'HR Processes',
      description: 'New hire document collection and sign-offs.',
      linkedForm: 'Onboarding Form',
      nodes: [
        { id: 'n1', type: 'start', title: 'New hire created', subtitle: 'Start trigger', x: 300, y: 20 },
        { id: 'n2', type: 'notify', title: 'Send docs to hire', subtitle: 'Email + in-app', x: 300, y: 130, channels: ['Email', 'In-app'] },
        { id: 'n3', type: 'approval', title: 'HR verification', subtitle: 'Approval node · 24h SLA', x: 300, y: 240, approver: 'HR manager', slaValue: 24, slaUnit: 'Hours' },
        { id: 'n4', type: 'timer', title: 'Wait 24h', subtitle: 'Delay', x: 300, y: 350, waitValue: 24, waitUnit: 'Hours' },
        { id: 'n5', type: 'end', title: 'Onboarded', subtitle: 'Finish', x: 300, y: 450 },
      ],
      connections: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4' },
        { from: 'n4', to: 'n5' },
      ],
    },
  },
  {
    id: 'scratch',
    title: 'Start from scratch',
    subtitle: 'Build a custom workflow from an empty canvas',
    iconClass: 'bg-gray-100 text-gray-500',
    defaults: {
      name: '',
      category: 'HR Processes',
      description: '',
      linkedForm: 'Leave Request Form (published)',
      nodes: [
        { id: 'n1', type: 'start', title: 'Form submitted', subtitle: 'Start trigger', x: 300, y: 40 },
        { id: 'n2', type: 'end', title: 'Completed', subtitle: 'Finish', x: 300, y: 440 },
      ],
      connections: [{ from: 'n1', to: 'n2' }],
    },
  },
]

const CATEGORIES = [
  'HR Processes',
  'Finance',
  'IT',
  'Procurement',
  'Operations',
  'Marketing',
  'Sales',
  'Legal',
]

const FORM_OPTIONS = [
  'Leave Request Form (published)',
  'Expense Claim Form',
  'Access Request Form',
  'PO Request Form',
  'Onboarding Form',
]

const TRIGGER_OPTIONS = [
  'Every form submission',
  'Only when amount > $1,000',
  'Manual trigger only',
  'On schedule (daily)',
]

const SUBMITTER_OPTIONS = ['All employees', 'Managers only', 'Specific roles', 'Department leads']

const DEPARTMENTS = ['Engineering', 'HR', 'Finance', 'Operations', 'Marketing', 'Sales']

const SLA_OPTIONS = ['Always', 'After first breach', 'Never']

function StepIndicator({ current }) {
  return (
    <div className="border-b border-gray-200 bg-white">
      
      <div className="px-6 py-4 flex items-center gap-3">
        {STEPS.map((s, i) => {
          const isCurrent = current === s.id
          const isDone = current > s.id
          return (
            <React.Fragment key={s.id}>
              <div className="flex items-center gap-2">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                    isDone
                      ? 'bg-green-500 text-white'
                      : isCurrent
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border border-gray-300 text-gray-400'
                  }`}
                >
                  {isDone ? '✓' : s.id}
                </div>
                <span
                  className={`text-sm ${
                    isCurrent
                      ? 'font-semibold text-gray-900'
                      : isDone
                      ? 'text-gray-700'
                      : 'text-gray-500'
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-px ${isDone ? 'bg-green-400' : 'bg-gray-200'}`} />
              )}
            </React.Fragment>
          )
        })}
        
      </div>
      
    </div>
    
  )
}

function Step1Template({ selected, onSelect }) {
  return (
    <div className="max-w-4xl mx-auto">
      <h2 className="text-xl font-bold text-gray-900">Choose a template to start with</h2>
      <p className="text-sm text-gray-500 mt-1 mb-6">
        Pick a pre-built workflow or start from scratch. You can customise everything in the next step.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {TEMPLATES.map((t) => {
          const isSelected = selected === t.id
          return (
            <button
              key={t.id}
              onClick={() => onSelect(t.id)}
              className={`text-left p-5 rounded-lg border transition ${
                isSelected
                  ? 'border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-200'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-md flex items-center justify-center mb-3 ${t.iconClass}`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <p className="font-semibold text-gray-900">{t.title}</p>
              <p className="text-sm text-gray-500 mt-1">{t.subtitle}</p>
              {isSelected && (
                <p className="mt-3 text-sm font-medium text-indigo-600 flex items-center gap-1">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  Selected
                </p>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Step2Builder({ data, setData }) {
  const { nodes, connections, selectedNodeId } = data
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null

  const selectNode = (id) => setData((d) => ({ ...d, selectedNodeId: id }))

  const updateNode = (updated) =>
    setData((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === updated.id ? updated : n)) }))

  const moveNode = (id, x, y) =>
    setData((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }))

  const deleteNode = (id) =>
    setData((d) => ({
      ...d,
      nodes: d.nodes.filter((n) => n.id !== id),
      connections: d.connections.filter((c) => c.from !== id && c.to !== id),
      selectedNodeId: d.selectedNodeId === id ? null : d.selectedNodeId,
    }))

  const addNode = (type, x = 60, y = 60) => {
    const def = NODE_DEFAULTS[type] || {}
    const id = createNodeId()
    const node = { id, type, x, y, ...def }
    setData((d) => ({ ...d, nodes: [...d.nodes, node], selectedNodeId: id }))
  }

  const addConnection = (conn) =>
    setData((d) => ({ ...d, connections: [...d.connections, conn] }))

  const deleteConnection = (idx) =>
    setData((d) => ({ ...d, connections: d.connections.filter((_, i) => i !== idx) }))

  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
      <div className="flex h-[640px] min-h-0">
        <NodeTypesSidebar onAddNode={(t) => addNode(t, 60, 60)} />
        <WorkflowEditor
          nodes={nodes}
          connections={connections}
          selectedNodeId={selectedNodeId}
          onSelectNode={selectNode}
          onMoveNode={moveNode}
          onDropNewNode={addNode}
          onDeleteNode={deleteNode}
          onAddConnection={addConnection}
          onDeleteConnection={deleteConnection}
        />
        <NodeConfig node={selectedNode} onChange={updateNode} />
      </div>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <section className="bg-white border border-gray-200 rounded-lg">
      <div className="px-5 py-3 border-b border-gray-100 bg-gray-50/60 rounded-t-lg">
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
      </div>
      <div className="p-5 space-y-4">{children}</div>
    </section>
  )
}

function Step3Settings({ data, setData }) {
  const { settings } = data
  const update = (patch) => setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
  const updateAdvanced = (patch) =>
    setData((d) => ({
      ...d,
      settings: { ...d.settings, advanced: { ...d.settings.advanced, ...patch } },
    }))

  const toggleDept = (dept) => {
    const has = settings.visibleDepartments.includes(dept)
    update({
      visibleDepartments: has
        ? settings.visibleDepartments.filter((d) => d !== dept)
        : [...settings.visibleDepartments, dept],
    })
  }

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-md border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400'

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Settings &amp; triggers</h2>
        <p className="text-sm text-gray-500 mt-1">
          Configure global settings, form linkage, and access for this workflow.
        </p>
      </div>

      <Section title="Basic info">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Workflow name</label>
          <input
            type="text"
            value={settings.name}
            onChange={(e) => update({ name: e.target.value })}
            placeholder="e.g. Leave Approval Workflow"
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea
            rows={3}
            value={settings.description}
            onChange={(e) => update({ description: e.target.value })}
            className={`${inputCls} resize-none`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
          <select
            value={settings.category}
            onChange={(e) => update({ category: e.target.value })}
            className={inputCls}
          >
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </Section>

      <Section title="Form & trigger linkage">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Linked form</label>
          <select
            value={settings.linkedForm}
            onChange={(e) => update({ linkedForm: e.target.value })}
            className={inputCls}
          >
            {FORM_OPTIONS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Trigger on</label>
          <select
            value={settings.triggerOn}
            onChange={(e) => update({ triggerOn: e.target.value })}
            className={inputCls}
          >
            {TRIGGER_OPTIONS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={settings.preventDuplicates}
            onChange={(e) => update({ preventDuplicates: e.target.checked })}
            className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-400"
          />
          Prevent duplicate submissions per user per day
        </label>
      </Section>

      <Section title="Access & permissions">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Who can submit</label>
          <select
            value={settings.whoCanSubmit}
            onChange={(e) => update({ whoCanSubmit: e.target.value })}
            className={inputCls}
          >
            {SUBMITTER_OPTIONS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <p className="block text-sm font-medium text-gray-700 mb-1">Visible to departments</p>
          <div className="flex flex-wrap gap-2">
            {DEPARTMENTS.map((d) => {
              const on = settings.visibleDepartments.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleDept(d)}
                  className={`px-3 py-1.5 text-xs rounded-md border transition flex items-center gap-1.5 ${
                    on
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-sm flex items-center justify-center ${
                      on ? 'bg-indigo-600 text-white' : 'border border-gray-300'
                    }`}
                  >
                    {on && (
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </span>
                  {d}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() =>
                update({
                  visibleDepartments:
                    settings.visibleDepartments.length === DEPARTMENTS.length ? [] : [...DEPARTMENTS],
                })
              }
              className="px-3 py-1.5 text-xs rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition"
            >
              All departments
            </button>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notify admin on SLA breach
          </label>
          <select
            value={settings.notifyOnSlaBreach}
            onChange={(e) => update({ notifyOnSlaBreach: e.target.value })}
            className={inputCls}
          >
            {SLA_OPTIONS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </Section>

      <Section title="Advanced options">
        {[
          { key: 'allowCancel', label: 'Allow submitter to cancel pending request' },
          { key: 'slackOnApproval', label: 'Send Slack notification on approval' },
          { key: 'autoPdf', label: 'Auto-generate PDF on workflow completion' },
          { key: 'webhookEnabled', label: 'Enable webhook on each node completion' },
        ].map((opt) => (
          <label
            key={opt.key}
            className="flex items-center justify-between text-sm text-gray-700"
          >
            <span>{opt.label}</span>
            <input
              type="checkbox"
              checked={!!settings.advanced[opt.key]}
              onChange={(e) => updateAdvanced({ [opt.key]: e.target.checked })}
              className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-400"
            />
          </label>
        ))}
      </Section>
    </div>
  )
}

function Step4Review({ data }) {
  const { settings, nodes, connections } = data
  const slaPolicy = useMemo(() => {
    const approvals = nodes.filter((n) => n.type === 'approval')
    if (approvals.length === 0) return 'No SLA defined'
    return approvals
      .map((a) => `${a.slaValue ?? 24}${(a.slaUnit || 'Hours')[0].toLowerCase()} ${a.title}`)
      .join(' · ')
  }, [nodes])

  const checklist = [
    { label: 'Linked form is published and active', ok: !!settings.linkedForm },
    {
      label: 'All approval nodes have an assigned approver',
      ok: nodes.filter((n) => n.type === 'approval').every((n) => !!n.approver),
    },
    {
      label: 'SLA deadlines configured on all approval nodes',
      ok: nodes.filter((n) => n.type === 'approval').every((n) => !!n.slaValue),
    },
    { label: 'Email notification templates selected', ok: true },
    { label: 'Webhook URL configured (optional)', ok: !settings.advanced.webhookEnabled },
  ]

  const connectionsCount = connections?.length ?? 0

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Review &amp; publish</h2>
        <p className="text-sm text-gray-500 mt-1">
          Everything looks good. Review the summary below, then hit Publish.
        </p>
      </div>

      <Section title="Workflow summary">
        <div className="flex justify-end -mt-2">
          <span className="px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-xs font-medium">
            Draft
          </span>
        </div>
        <dl className="grid grid-cols-3 gap-y-2 text-sm">
          {[
            ['Name', settings.name || '(unnamed)'],
            ['Category', settings.category],
            ['Linked form', settings.linkedForm.replace(' (published)', '')],
            ['Trigger', settings.triggerOn],
            ['Departments', settings.visibleDepartments.join(', ') || 'None'],
            ['SLA policy', slaPolicy],
            [
              'PDF generation',
              settings.advanced.autoPdf ? 'Enabled on completion' : 'Disabled',
            ],
          ].map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="col-span-1 text-gray-500">{k}</dt>
              <dd className="col-span-2 font-medium text-gray-800">{v}</dd>
            </React.Fragment>
          ))}
        </dl>
      </Section>

      <Section title="Workflow canvas preview">
        <div className="flex items-center justify-between -mt-2 mb-1">
          <span className="text-xs text-gray-500">
            {nodes.length} nodes · {connectionsCount} connections
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {nodes.map((n, i) => {
            const s = NODE_STYLES[n.type] || NODE_STYLES.start
            return (
              <React.Fragment key={n.id}>
                <span className={`px-3 py-1.5 rounded-md border text-sm font-medium ${s.card} ${s.title}`}>
                  {n.title}
                </span>
                {i < nodes.length - 1 && <span className="text-gray-400">→</span>}
              </React.Fragment>
            )
          })}
        </div>
        {nodes.some((n) => n.type === 'condition') && (
          <p className="mt-3 text-xs text-gray-500">
            Rejection path: Decision → Notify rejection (Email + in-app)
          </p>
        )}
      </Section>

      <Section title="Checklist before publishing">
        <ul className="-my-2">
          {checklist.map((c) => (
            <li key={c.label} className="flex items-center gap-2 py-2 border-b border-gray-100 last:border-0">
              <span
                className={`w-5 h-5 rounded-md flex items-center justify-center ${
                  c.ok ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <span className="text-sm text-gray-700">{c.label}</span>
            </li>
          ))}
        </ul>
      </Section>

      <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-900">
        Publishing will make this workflow live immediately. Existing form submissions will be
        routed through this workflow. You can pause or unpublish at any time from the workflow list.
      </div>
    </div>
  )
}

function NewWorkflow() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [data, setData] = useState(() => {
    const tpl = TEMPLATES.find((t) => t.id === 'scratch')
    return {
      template: 'scratch',
      nodes: tpl.defaults.nodes.map((n) => ({ ...n })),
      connections: tpl.defaults.connections.map((c) => ({ ...c })),
      selectedNodeId: null,
      settings: {
        name: '',
        description: '',
        category: 'HR Processes',
        linkedForm: 'Leave Request Form (published)',
        triggerOn: 'Every form submission',
        preventDuplicates: true,
        whoCanSubmit: 'All employees',
        visibleDepartments: ['Engineering', 'HR', 'Finance', 'Operations'],
        notifyOnSlaBreach: 'Always',
        advanced: {
          allowCancel: false,
          slackOnApproval: true,
          autoPdf: true,
          webhookEnabled: false,
        },
      },
    }
  })

  const applyTemplate = (templateId) => {
    const tpl = TEMPLATES.find((t) => t.id === templateId)
    setData((d) => ({
      ...d,
      template: templateId,
      nodes: tpl.defaults.nodes.map((n) => ({ ...n })),
      connections: tpl.defaults.connections.map((c) => ({ ...c })),
      selectedNodeId: null,
      settings: {
        ...d.settings,
        name: tpl.defaults.name || d.settings.name,
        category: tpl.defaults.category || d.settings.category,
        description: tpl.defaults.description || d.settings.description,
        linkedForm: tpl.defaults.linkedForm || d.settings.linkedForm,
      },
    }))
  }

  const handleDiscard = () => {
    if (window.confirm('Discard this workflow? Unsaved changes will be lost.')) {
      navigate('/workflows')
    }
  }

  const handlePublish = () => {
    workflowsStore.add({
      name: data.settings.name || 'Untitled workflow',
      description: data.settings.description,
      category: mapCategory(data.settings.category),
      steps: data.nodes.length,
      status: 'Active',
    })
    navigate('/workflows')
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 text-gray-800">
    

      <StepIndicator current={step} />

      <main className="flex-1 p-6 overflow-y-auto">
        {step === 1 && <Step1Template selected={data.template} onSelect={applyTemplate} />}
        {step === 2 && <Step2Builder data={data} setData={setData} />}
        {step === 3 && <Step3Settings data={data} setData={setData} />}
        {step === 4 && <Step4Review data={data} />}
      </main>

      <footer className="h-16 bg-white border-t border-gray-200 px-6 flex items-center justify-between">
        <p className="text-sm text-gray-500">Step {step} of {STEPS.length}</p>
        <div className="flex items-center gap-2">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-2 rounded-md border border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700 transition flex items-center gap-1.5"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              Back
            </button>
          )}
          <button
            onClick={handleDiscard}
            className="px-4 py-2 rounded-md border border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700 transition flex items-center gap-1.5"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            Discard
          </button>
          {step < 4 ? (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="px-4 py-2 rounded-md border border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700 transition flex items-center gap-1.5"
            >
              Continue
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ) : (
            <button
              onClick={handlePublish}
              className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm transition flex items-center gap-1.5"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              Publish workflow
            </button>
          )}
        </div>
      </footer>
      
    </div>
  )
}

function mapCategory(c) {
  const map = {
    'HR Processes': 'HR',
    Finance: 'Finance',
    IT: 'IT',
    Procurement: 'Procurement',
    Operations: 'Operations',
    Marketing: 'Marketing',
    Sales: 'Sales',
    Legal: 'Legal',
  }
  return map[c] || 'Operations'
}

export default NewWorkflow
