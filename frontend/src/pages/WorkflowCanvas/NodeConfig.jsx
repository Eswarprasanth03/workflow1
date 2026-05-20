import { NODE_STYLES } from "./nodeStyles";

const APPROVERS = ["Direct manager", "HR manager", "Department head", "CEO"];
const SLA_UNITS = ["Minutes", "Hours", "Days"];
const BREACH_ACTIONS = [
  "Escalate to admin",
  "Auto-approve",
  "Auto-reject",
  "Notify team",
];

export default function NodeConfig({ node, onChange }) {
  if (!node) {
    return (
      <aside className="w-80 shrink-0 border-l border-gray-200 bg-white px-5 py-6">
        <div className="text-[11px] font-semibold tracking-wider text-gray-500 mb-3">
          NODE CONFIG
        </div>
        <div className="text-sm text-gray-400 mt-10 text-center">
          Select a node on the canvas to configure it.
        </div>
      </aside>
    );
  }

  const s = NODE_STYLES[node.type] || NODE_STYLES.start;
  const update = (patch) => onChange({ ...node, ...patch });

  return (
    <aside className="w-80 shrink-0 border-l border-gray-200 bg-white px-5 py-6 overflow-y-auto">
      <div className="text-[11px] font-semibold tracking-wider text-gray-500 mb-3">
        NODE CONFIG
      </div>

      <div className={`rounded-lg border px-4 py-3 mb-5 ${s.card}`}>
        <div className={`text-sm font-semibold ${s.title}`}>{node.title}</div>
        <div className={`text-xs mt-0.5 ${s.subtitle}`}>{s.label} node</div>
      </div>

      <Field label="Title">
        <input
          type="text"
          value={node.title}
          onChange={(e) => update({ title: e.target.value })}
          className={inputCls}
        />
      </Field>

      <Field label="Subtitle">
        <input
          type="text"
          value={node.subtitle || ""}
          onChange={(e) => update({ subtitle: e.target.value })}
          className={inputCls}
        />
      </Field>

      {node.type === "approval" && (
        <>
          <Field label="Assigned approver">
            <select
              value={node.approver || APPROVERS[0]}
              onChange={(e) => update({ approver: e.target.value })}
              className={inputCls}
            >
              {APPROVERS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </Field>

          <Field label="SLA deadline">
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={node.slaValue ?? 24}
                onChange={(e) => update({ slaValue: Number(e.target.value) })}
                className={`${inputCls} w-20`}
              />
              <select
                value={node.slaUnit || "Hours"}
                onChange={(e) => update({ slaUnit: e.target.value })}
                className={`${inputCls} flex-1`}
              >
                {SLA_UNITS.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
          </Field>

          <Field label="On SLA breach">
            <select
              value={node.onBreach || BREACH_ACTIONS[0]}
              onChange={(e) => update({ onBreach: e.target.value })}
              className={inputCls}
            >
              {BREACH_ACTIONS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Field>

          <Checkbox
            checked={!!node.sequential}
            onChange={(v) => update({ sequential: v })}
            label="Sequential approval"
          />
        </>
      )}

      {node.type === "condition" && (
        <Field label="Branches (one per line)">
          <textarea
            rows={3}
            value={(node.branches || ["Approved", "Rejected"]).join("\n")}
            onChange={(e) =>
              update({ branches: e.target.value.split("\n").filter(Boolean) })
            }
            className={`${inputCls} resize-y`}
          />
        </Field>
      )}

      {node.type === "notify" && (
        <Field label="Channels">
          <div className="space-y-1.5">
            {["Email", "In-app", "SMS", "Slack"].map((c) => (
              <Checkbox
                key={c}
                label={c}
                checked={(node.channels || ["Email", "In-app"]).includes(c)}
                onChange={(v) => {
                  const prev = node.channels || ["Email", "In-app"];
                  update({
                    channels: v ? [...prev, c] : prev.filter((x) => x !== c),
                  });
                }}
              />
            ))}
          </div>
        </Field>
      )}

      {node.type === "timer" && (
        <Field label="Wait duration">
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={node.waitValue ?? 1}
              onChange={(e) => update({ waitValue: Number(e.target.value) })}
              className={`${inputCls} w-20`}
            />
            <select
              value={node.waitUnit || "Hours"}
              onChange={(e) => update({ waitUnit: e.target.value })}
              className={`${inputCls} flex-1`}
            >
              {SLA_UNITS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </div>
        </Field>
      )}
    </aside>
  );
}

const inputCls =
  "w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";

function Field({ label, children }) {
  return (
    <div className="mb-4">
      <label className="block text-xs font-medium text-gray-700 mb-1.5">
        {label}
      </label>
      {children}
    </div>
  );
}

function Checkbox({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-gray-300 accent-blue-600"
      />
      <span className="text-sm text-gray-700">{label}</span>
    </label>
  );
}
