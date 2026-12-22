import { useEffect, useState } from 'react'
import { ArrowLeft, Building2, MapPin, Pencil, RotateCcw, UserRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import api from '../../lib/api'
import VendorForm from './VendorForm'

function VendorDetailsPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const canManage = ['admin', 'procurement_manager'].includes(user.role)
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
    let active = true
    api
      .get(`/vendors/${id}`)
      .then(({ data }) => {
        if (active) setVendor(data.vendor)
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load vendor details.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  async function changeStatus() {
    const nextStatus = vendor.status === 'active' ? 'inactive' : 'active'
    setError('')
    try {
      const { data } = await api.patch(`/vendors/${vendor._id}/status`, { status: nextStatus })
      setVendor(data.vendor)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update vendor status.')
    }
  }

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading vendor details…</p>
  }

  if (error && !vendor) {
    return (
      <div>
        <Link className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700" to="/vendors">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to vendors
        </Link>
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      </div>
    )
  }

  if (!vendor) return null

  return (
    <div>
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900" to="/vendors">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to vendors
      </Link>

      {error && (
        <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-slate-200 p-6 md:p-8">
          <div className="flex items-start gap-4">
            <span className="grid size-12 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
              <Building2 size={23} aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">{vendor.name}</h1>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  vendor.status === 'active'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {vendor.status === 'active' ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">{vendor.category}</p>
            </div>
          </div>
          {canManage && (
            <div className="flex gap-2">
              <button
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => setFormOpen(true)}
                type="button"
              >
                <Pencil size={15} aria-hidden="true" />
                Edit
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={changeStatus}
                type="button"
              >
                {vendor.status === 'active' ? 'Deactivate' : <><RotateCcw size={15} aria-hidden="true" /> Reactivate</>}
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-8 p-6 md:grid-cols-2 md:p-8">
          <section>
            <h2 className="font-semibold text-slate-900">Contact information</h2>
            <div className="mt-5 space-y-4 text-sm">
              <div className="flex gap-3">
                <UserRound className="mt-0.5 text-slate-400" size={17} aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-800">{vendor.contactPerson}</p>
                  <p className="mt-1 text-slate-500">Primary contact</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Email</p>
                <a className="mt-1 inline-block text-indigo-700 hover:underline" href={`mailto:${vendor.email}`}>
                  {vendor.email}
                </a>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Phone</p>
                <a className="mt-1 inline-block text-slate-800" href={`tel:${vendor.phone}`}>
                  {vendor.phone}
                </a>
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-semibold text-slate-900">Business address</h2>
            <div className="mt-5 flex gap-3 text-sm">
              <MapPin className="mt-0.5 shrink-0 text-slate-400" size={17} aria-hidden="true" />
              <address className="not-italic leading-6 text-slate-700">
                {vendor.address.line1}
                {vendor.address.line2 && <><br />{vendor.address.line2}</>}
                <br />
                {vendor.address.city}, {vendor.address.region} {vendor.address.postalCode}
                <br />
                {vendor.address.country}
              </address>
            </div>
          </section>

          <section>
            <h2 className="font-semibold text-slate-900">Payment and tax</h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-slate-500">Payment terms</dt>
                <dd className="mt-1 font-medium text-slate-800">{vendor.paymentTermsDays} days</dd>
              </div>
              <div>
                <dt className="text-slate-500">GST / tax ID</dt>
                <dd className="mt-1 font-medium text-slate-800">{vendor.taxId || 'Not provided'}</dd>
              </div>
            </dl>
          </section>

          <section>
            <h2 className="font-semibold text-slate-900">Notes</h2>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {vendor.notes || 'No notes added.'}
            </p>
          </section>
        </div>
      </section>

      {formOpen && (
        <VendorForm
          vendor={vendor}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false)
            setLoading(true)
            api.get(`/vendors/${id}`)
              .then(({ data }) => setVendor(data.vendor))
              .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to reload vendor details.'))
              .finally(() => setLoading(false))
          }}
        />
      )}
    </div>
  )
}

export default VendorDetailsPage
