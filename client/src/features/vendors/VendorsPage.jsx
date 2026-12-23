import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownUp, Plus, Search, Users } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import api from '../../lib/api'
import VendorForm from './VendorForm'

function VendorsPage() {
  const { user } = useAuth()
  const canManage = ['admin', 'procurement_manager'].includes(user.role)
  const [vendors, setVendors] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const [category, setCategory] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formVendor, setFormVendor] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    const params = { page, limit: 20, status, sortBy, sortOrder }
    if (search) params.search = search
    if (category.trim()) params.category = category.trim()

    api
      .get('/vendors', { params })
      .then(({ data }) => {
        if (active) {
          setVendors(data.vendors)
          setPagination(data.pagination)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load vendors.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, search, status, category, sortBy, sortOrder, refreshKey])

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

  function toggleSort() {
    setLoading(true)
    if (sortBy !== 'name') setSortBy('name')
    setSortOrder((current) => (current === 'asc' ? 'desc' : 'asc'))
  }

  function closeForm() {
    setFormOpen(false)
    setFormVendor(null)
  }

  function handleSaved() {
    closeForm()
    setLoading(true)
    setRefreshKey((current) => current + 1)
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-indigo-600">Directory</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Vendors</h1>
          <p className="mt-2 text-sm text-slate-600">
            Manage supplier contact details and payment terms.
          </p>
        </div>
        {canManage && (
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            onClick={() => {
              setFormVendor(null)
              setFormOpen(true)
            }}
            type="button"
          >
            <Plus size={17} aria-hidden="true" />
            Add vendor
          </button>
        )}
      </div>

      <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <form className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_160px_180px_auto_auto]" onSubmit={applySearch}>
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} aria-hidden="true" />
            <span className="sr-only">Search vendors</span>
            <input
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm"
              maxLength={100}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search name, contact, category, tax ID"
              value={searchText}
            />
          </label>
          <label className="sr-only" htmlFor="vendor-status-filter">Vendor status</label>
          <select
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            id="vendor-status-filter"
            onChange={(event) => updateFilter(setStatus, event.target.value)}
            value={status}
          >
            <option value="active">Active vendors</option>
            <option value="inactive">Inactive vendors</option>
          </select>
          <label className="sr-only" htmlFor="vendor-category-filter">Category filter</label>
          <input
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            id="vendor-category-filter"
            maxLength={80}
            onChange={(event) => updateFilter(setCategory, event.target.value)}
            placeholder="Filter by category"
            value={category}
          />
          <button
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            onClick={toggleSort}
            type="button"
          >
            <ArrowDownUp size={16} aria-hidden="true" />
            Name {sortBy === 'name' ? (sortOrder === 'asc' ? 'A–Z' : 'Z–A') : 'sort'}
          </button>
          <button
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
            type="submit"
          >
            Search
          </button>
        </form>
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <span>Sort by</span>
          <select
            aria-label="Sort vendors by"
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            onChange={(event) => updateFilter(setSortBy, event.target.value)}
            value={sortBy}
          >
            <option value="createdAt">Date added</option>
            <option value="name">Name</option>
            <option value="category">Category</option>
            <option value="email">Email</option>
            <option value="updatedAt">Recently updated</option>
          </select>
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
            <h2 className="font-semibold text-slate-900">Vendor directory</h2>
            <p className="mt-1 text-xs text-slate-500">
              {pagination ? `${pagination.total} ${status} vendors` : 'Supplier records'}
            </p>
          </div>
          <Users className="text-slate-400" size={19} aria-hidden="true" />
        </div>
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading vendors…</p>
        ) : vendors.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium text-slate-800">No vendors found</p>
            <p className="mt-1 text-sm text-slate-500">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Vendor</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Payment terms</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((vendor) => (
                  <tr className="hover:bg-slate-50/70" key={vendor._id}>
                    <td className="px-5 py-4">
                      <Link className="font-semibold text-indigo-700 hover:text-indigo-900" to={`/vendors/${vendor._id}`}>
                        {vendor.name}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">{vendor.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-800">{vendor.contactPerson}</p>
                      <p className="mt-1 text-xs text-slate-500">{vendor.phone}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{vendor.category}</td>
                    <td className="px-5 py-4 text-slate-600">{vendor.paymentTermsDays} days</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        vendor.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {vendor.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <Link className="font-medium text-indigo-700 hover:text-indigo-900" to={`/vendors/${vendor._id}`}>
                          View
                        </Link>
                        {canManage && (
                          <button
                            className="font-medium text-slate-600 hover:text-slate-900"
                            onClick={() => {
                              setFormVendor(vendor)
                              setFormOpen(true)
                            }}
                            type="button"
                          >
                            Edit
                          </button>
                        )}
                      </div>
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
        <VendorForm vendor={formVendor} onClose={closeForm} onSaved={handleSaved} />
      )}
    </div>
  )
}

export default VendorsPage
