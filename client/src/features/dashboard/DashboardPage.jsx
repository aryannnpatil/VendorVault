import { ArrowUpRight, Boxes, CircleDollarSign, FileCheck2 } from 'lucide-react'

const metrics = [
  {
    label: 'Active vendors',
    value: '—',
    note: 'Vendor records will appear here',
    icon: Boxes,
  },
  {
    label: 'Open purchase orders',
    value: '—',
    note: 'Track purchasing activity',
    icon: FileCheck2,
  },
  {
    label: 'Spend this month',
    value: '—',
    note: 'Monitor procurement spend',
    icon: CircleDollarSign,
  },
]

function DashboardPage() {
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-indigo-600">Overview</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            A clear view of your vendor and procurement activity.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
          Workspace setup <ArrowUpRight size={16} aria-hidden="true" />
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {metrics.map(({ label, value, note, icon: Icon }) => (
          <article
            key={label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/40"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <span className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="mt-5 text-3xl font-semibold tracking-tight">{value}</p>
            <p className="mt-1 text-xs text-slate-500">{note}</p>
          </article>
        ))}
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold">Getting started</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          The project foundation is in place. Vendor, purchasing, invoice, and
          performance workflows will be added in the next development phases.
        </p>
      </section>
    </div>
  )
}

export default DashboardPage
