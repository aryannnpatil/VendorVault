import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Clock3, Pencil, RotateCcw, Send, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import api from '../../lib/api'
import PurchaseOrderForm from './PurchaseOrderForm'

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

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

function formatPaise(paise) {
  return moneyFormatter.format(paise / 100)
}

function formatDate(value) {
  return value ? dateFormatter.format(new Date(value)) : 'Not set'
}

function PurchaseOrderDetailsPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const canManage = ['admin', 'procurement_manager'].includes(user.role)
  const isAdmin = user.role === 'admin'
  const [purchaseOrder, setPurchaseOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [reasonAction, setReasonAction] = useState('')
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    api
      .get(`/purchase-orders/${id}`)
      .then(({ data }) => {
        if (active) {
          setPurchaseOrder(data.purchaseOrder)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load purchase-order details.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id, refreshKey])

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading purchase order…</p>
  }

  if (error && !purchaseOrder) {
    return (
      <div>
        <Link className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700" to="/purchase-orders">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to purchase orders
        </Link>
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      </div>
    )
  }

  if (!purchaseOrder) return null

  const createdBy = String(purchaseOrder.createdBy)
  const isCreator = createdBy === String(user._id)
  const canCancel = canManage && (
    isAdmin
      ? ['draft', 'submitted', 'approved'].includes(purchaseOrder.status)
      : isCreator && ['draft', 'submitted'].includes(purchaseOrder.status)
  )
  const canEdit = canManage && ['draft', 'rejected'].includes(purchaseOrder.status)

  async function performAction(action, actionReason) {
    setActionLoading(true)
    setActionError('')
    try {
      const body = { version: purchaseOrder.__v }
      if (actionReason) body.reason = actionReason
      await api.post(`/purchase-orders/${purchaseOrder._id}/${action}`, body)
      setReasonAction('')
      setReason('')
      setLoading(true)
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to update the purchase order.')
    } finally {
      setActionLoading(false)
    }
  }

  function startReasonAction(action) {
    setReason('')
    setActionError('')
    setReasonAction(action)
  }

  function confirmReasonAction(event) {
    event.preventDefault()
    if (!reason.trim()) {
      setActionError('Enter a reason to continue.')
      return
    }
    performAction(reasonAction, reason.trim())
  }

  return (
    <div>
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900" to="/purchase-orders">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to purchase orders
      </Link>

      {error && (
        <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-slate-200 p-6 md:p-8">
          <div>
            <p className="text-sm font-medium text-indigo-600">Purchase order</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{purchaseOrder.poNumber}</h1>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[purchaseOrder.status]}`}>
                {purchaseOrder.status.replace('-', ' ')}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-500">{purchaseOrder.vendorSnapshot.name}</p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <button
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  onClick={() => setFormOpen(true)}
                  type="button"
                >
                  <Pencil size={15} aria-hidden="true" />
                  Edit draft
                </button>
              )}
              {purchaseOrder.status === 'draft' && (
                <button
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                  disabled={actionLoading}
                  onClick={() => performAction('submit')}
                  type="button"
                >
                  <Send size={15} aria-hidden="true" />
                  Submit for approval
                </button>
              )}
              {purchaseOrder.status === 'submitted' && isAdmin && (
                <>
                  <button
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                    disabled={actionLoading}
                    onClick={() => performAction('approve')}
                    type="button"
                  >
                    <Check size={15} aria-hidden="true" />
                    Approve
                  </button>
                  <button
                    className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                    disabled={actionLoading}
                    onClick={() => startReasonAction('reject')}
                    type="button"
                  >
                    <X size={15} aria-hidden="true" />
                    Reject
                  </button>
                </>
              )}
              {purchaseOrder.status === 'rejected' && (
                <button
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                  disabled={actionLoading}
                  onClick={() => performAction('reopen')}
                  type="button"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Reopen as draft
                </button>
              )}
              {purchaseOrder.status === 'approved' && (
                <button
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                  disabled={actionLoading}
                  onClick={() => performAction('mark-ordered')}
                  type="button"
                >
                  <Send size={15} aria-hidden="true" />
                  Mark ordered
                </button>
              )}
              {purchaseOrder.status === 'ordered' && (
                <button
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                  disabled={actionLoading}
                  onClick={() => performAction('receive')}
                  type="button"
                >
                  <Check size={15} aria-hidden="true" />
                  Mark received
                </button>
              )}
              {canCancel && (
                <button
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                  disabled={actionLoading}
                  onClick={() => startReasonAction('cancel')}
                  type="button"
                >
                  Cancel order
                </button>
              )}
            </div>
          )}
        </div>

        {actionError && (
          <p className="mx-6 mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 md:mx-8" role="alert">
            {actionError}
          </p>
        )}

        {reasonAction && (
          <form className="mx-6 mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 md:mx-8" onSubmit={confirmReasonAction}>
            <label className="block text-sm font-medium text-slate-800">
              {reasonAction === 'reject' ? 'Reason for rejection' : 'Reason for cancellation'}
              <textarea
                autoFocus
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                maxLength={500}
                onChange={(event) => setReason(event.target.value)}
                required
                rows={2}
                value={reason}
              />
            </label>
            <div className="mt-3 flex justify-end gap-2">
              <button
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
                onClick={() => setReasonAction('')}
                type="button"
              >
                Keep order
              </button>
              <button
                className="rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                disabled={actionLoading || !reason.trim()}
                type="submit"
              >
                {actionLoading ? 'Saving…' : reasonAction === 'reject' ? 'Confirm rejection' : 'Confirm cancellation'}
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-8 p-6 md:grid-cols-[1.4fr_1fr] md:p-8">
          <div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Order date</p>
                <p className="mt-1 font-medium text-slate-800">{formatDate(purchaseOrder.orderDate)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Expected delivery</p>
                <p className="mt-1 font-medium text-slate-800">{formatDate(purchaseOrder.expectedDeliveryDate)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Created</p>
                <p className="mt-1 font-medium text-slate-800">{formatDate(purchaseOrder.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Vendor tax ID</p>
                <p className="mt-1 font-medium text-slate-800">{purchaseOrder.vendorSnapshot.taxId || 'Not provided'}</p>
              </div>
            </div>

            <section className="mt-8">
              <h2 className="font-semibold text-slate-900">Items</h2>
              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Description</th>
                      <th className="px-4 py-3 text-right font-medium">Qty</th>
                      <th className="px-4 py-3 text-right font-medium">Unit price</th>
                      <th className="px-4 py-3 text-right font-medium">Line total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchaseOrder.lineItems.map((item, index) => (
                      <tr key={`${item.description}-${index}`}>
                        <td className="px-4 py-3 text-slate-800">{item.description}</td>
                        <td className="px-4 py-3 text-right text-slate-600">{item.quantity}</td>
                        <td className="px-4 py-3 text-right text-slate-600">{formatPaise(item.unitPricePaise)}</td>
                        <td className="px-4 py-3 text-right font-medium text-slate-800">{formatPaise(item.lineTotalPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="mt-7">
              <h2 className="font-semibold text-slate-900">Notes</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {purchaseOrder.notes || 'No notes added.'}
              </p>
            </section>
          </div>

          <aside className="space-y-6">
            <section className="rounded-xl bg-slate-50 p-5">
              <h2 className="font-semibold text-slate-900">Order total</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Subtotal</dt><dd>{formatPaise(purchaseOrder.subtotalPaise)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Tax ({(purchaseOrder.taxRateBps / 100).toFixed(2)}%)</dt><dd>{formatPaise(purchaseOrder.taxPaise)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-slate-200 pt-3 font-semibold text-slate-900">
                  <dt>Total</dt><dd>{formatPaise(purchaseOrder.totalPaise)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-slate-500">INR · Totals calculated and verified by the server.</p>
            </section>

            <section>
              <h2 className="font-semibold text-slate-900">Status history</h2>
              <ol className="mt-4 space-y-4">
                {purchaseOrder.statusHistory.map((entry, index) => (
                  <li className="relative flex gap-3" key={`${entry.newStatus}-${entry.timestamp}-${index}`}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-700">
                      <Clock3 size={15} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 border-b border-slate-100 pb-4">
                      <p className="text-sm font-medium capitalize text-slate-800">
                        {entry.previousStatus ? `${entry.previousStatus} → ` : ''}{entry.newStatus}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(entry.timestamp)} · Actor {String(entry.actor).slice(-6)}
                      </p>
                      {entry.reason && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{entry.reason}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </section>

      {formOpen && (
        <PurchaseOrderForm
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false)
            setLoading(true)
            setRefreshKey((current) => current + 1)
          }}
          purchaseOrder={purchaseOrder}
        />
      )}
    </div>
  )
}

export default PurchaseOrderDetailsPage
