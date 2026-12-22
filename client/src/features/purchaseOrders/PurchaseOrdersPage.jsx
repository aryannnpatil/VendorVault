import { useEffect, useState } from 'react'
import { ClipboardList, Plus, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import api from '../../lib/api'
import PurchaseOrderForm from './PurchaseOrderForm'

const statuses = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'ordered',
  'received',
  'cancelled',
]

const statusStyles = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
  ordered: 'bg-blue-50 text-blue-700',
  received: 'bg-indigo-50 text-indigo-700',
  cancelled: 'bg-slate-100 text-slate-500',
}

const moneyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
})

function formatPaise(paise) {
  return moneyFormatter.format(paise / 100)
}

function PurchaseOrdersPage() {
  const { user } = useAuth()
  const canManage = ['admin', 'procurement_manager'].includes(user.role)
  const [orders, setOrders] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    const params = { page, limit: 20, sortBy, sortOrder }
    if (search) params.search = search
    if (status) params.status = status
    if (fromDate) params.fromDate = fromDate
    if (toDate) params.toDate = toDate

    api
      .get('/purchase-orders', { params })
      .then(({ data }) => {
        if (active) {
          setOrders(data.purchaseOrders)
          setPagination(data.pagination)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load purchase orders.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, search, status, fromDate, toDate, sortBy, sortOrder, refreshKey])

  function applySearch(event) {
    event.preventDefault()
    setLoading(true)
    setPage(1)
    setSearch(searchText.trim())
  }

  function updateFilter(setter, value) {
    setLoading(true)
    setPage(1)
    setter(value)
  }

  function handleSaved() {
    setFormOpen(false)
    setLoading(true)
    setRefreshKey((current) => current + 1)
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-indigo-600">Procurement</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Purchase orders</h1>
          <p className="mt-2 text-sm text-slate-600">
            Draft, submit, and track supplier orders through approval.
          </p>
        </div>
        {canManage && (
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            onClick={() => setFormOpen(true)}
            type="button"
          >
            <Plus size={17} aria-hidden="true" />
            New purchase order
          </button>
        )}
      </div>

      <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <form className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_160px_160px_160px_auto]" onSubmit={applySearch}>
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} aria-hidden="true" />
            <span className="sr-only">Search purchase orders</span>
            <input
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm"
              maxLength={100}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search PO number, vendor, item"
              value={searchText}
            />
          </label>
          <label className="sr-only" htmlFor="purchase-order-status-filter">Status</label>
          <select
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            id="purchase-order-status-filter"
            onChange={(event) => updateFilter(setStatus, event.target.value)}
            value={status}
          >
            <option value="">All statuses</option>
            {statuses.map((value) => (
              <option key={value} value={value}>{value.replace('-', ' ')}</option>
            ))}
          </select>
          <label className="text-xs text-slate-500">
            From date
            <input
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
              onChange={(event) => updateFilter(setFromDate, event.target.value)}
              type="date"
              value={fromDate}
            />
          </label>
          <label className="text-xs text-slate-500">
            To date
            <input
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
              min={fromDate || undefined}
              onChange={(event) => updateFilter(setToDate, event.target.value)}
              type="date"
              value={toDate}
            />
          </label>
          <button
            className="self-end rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
            type="submit"
          >
            Search
          </button>
        </form>
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <span>Sort by</span>
          <select
            aria-label="Sort purchase orders by"
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            onChange={(event) => updateFilter(setSortBy, event.target.value)}
            value={sortBy}
          >
            <option value="createdAt">Date created</option>
            <option value="orderDate">Order date</option>
            <option value="poNumber">PO number</option>
            <option value="status">Status</option>
            <option value="totalPaise">Total</option>
            <option value="updatedAt">Recently updated</option>
          </select>
          <button
            className="rounded-md px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
            onClick={() => {
              setLoading(true)
              setSortOrder((current) => current === 'asc' ? 'desc' : 'asc')
            }}
            type="button"
          >
            {sortOrder === 'asc' ? 'Ascending' : 'Descending'}
          </button>
        </div>
      </section>

      {error && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">Order register</h2>
            <p className="mt-1 text-xs text-slate-500">
              {pagination ? `${pagination.total} purchase orders` : 'Purchase order records'}
            </p>
          </div>
          <ClipboardList className="text-slate-400" size={19} aria-hidden="true" />
        </div>
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading purchase orders…</p>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium text-slate-800">No purchase orders found</p>
            <p className="mt-1 text-sm text-slate-500">Try changing the filters or create a new order.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Purchase order</th>
                  <th className="px-5 py-3 font-medium">Vendor</th>
                  <th className="px-5 py-3 font-medium">Order date</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr className="hover:bg-slate-50/70" key={order._id}>
                    <td className="px-5 py-4 font-semibold text-slate-900">{order.poNumber}</td>
                    <td className="px-5 py-4 text-slate-700">{order.vendorSnapshot.name}</td>
                    <td className="px-5 py-4 text-slate-600">
                      {new Date(order.orderDate).toLocaleDateString('en-IN', { timeZone: 'UTC' })}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-800">{formatPaise(order.totalPaise)}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[order.status]}`}>
                        {order.status.replace('-', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        className="font-medium text-indigo-700 hover:text-indigo-900"
                        to={`/purchase-orders/${order._id}`}
                      >
                        View details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pagination && pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm">
            <span className="text-slate-500">Page {page} of {pagination.pages}</span>
            <div className="flex gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true)
                  setPage((current) => current - 1)
                }}
                type="button"
              >
                Previous
              </button>
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
                disabled={page >= pagination.pages}
                onClick={() => {
                  setLoading(true)
                  setPage((current) => current + 1)
                }}
                type="button"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {formOpen && (
        <PurchaseOrderForm onClose={() => setFormOpen(false)} onSaved={handleSaved} />
      )}
    </div>
  )
}

export default PurchaseOrdersPage
