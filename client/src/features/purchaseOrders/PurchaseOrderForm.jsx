import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import api from '../../lib/api'
import {
  clearPendingIdempotencyKey,
  idempotencyKeyForPayload,
} from './idempotencyKey'

const MAX_LINE_ITEMS = 100
const MAX_QUANTITY = 10000
const MAX_UNIT_PRICE_PAISE = 1000000000
const MAX_TOTAL_PAISE = 1000000000000000

const moneyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
})

function formatPaise(paise) {
  return moneyFormatter.format(paise / 100)
}

function paiseToInput(paise) {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`
}

function parseRupees(value) {
  if (!/^\d{1,8}(?:\.\d{0,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(paise) && paise <= MAX_UNIT_PRICE_PAISE ? paise : null
}

function parseTaxPercent(value) {
  if (!/^\d{1,3}(?:\.\d{0,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const basisPoints = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(basisPoints) && basisPoints <= 10000 ? basisPoints : null
}

function utcDate(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : ''
}

function makeInitialValues(order) {
  return {
    vendorId: order?.vendor || '',
    orderDate: utcDate(order?.orderDate) || new Date().toISOString().slice(0, 10),
    expectedDeliveryDate: utcDate(order?.expectedDeliveryDate),
    taxPercent: String((order?.taxRateBps ?? 0) / 100),
    notes: order?.notes || '',
    lineItems: order?.lineItems?.map((item) => ({
      description: item.description,
      quantity: String(item.quantity),
      unitPrice: paiseToInput(item.unitPricePaise),
    })) || [{ description: '', quantity: '1', unitPrice: '' }],
  }
}

function calculatePreview(lineItems, taxRateBps) {
  const subtotal = lineItems.reduce((sum, item) => {
    const unitPrice = parseRupees(item.unitPrice)
    const quantity = Number(item.quantity)
    if (unitPrice === null || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return sum
    }
    return sum + unitPrice * quantity
  }, 0)
  const quotient = Math.floor(subtotal / 10000)
  const remainder = subtotal % 10000
  const tax = quotient * taxRateBps + Math.floor((remainder * taxRateBps + 5000) / 10000)
  return { subtotal, tax, total: subtotal + tax }
}

function PurchaseOrderForm({ purchaseOrder, onClose, onSaved }) {
  const { user } = useAuth()
  const [values, setValues] = useState(() => makeInitialValues(purchaseOrder))
  const [vendors, setVendors] = useState([])
  const [vendorsLoading, setVendorsLoading] = useState(true)
  const [vendorPagination, setVendorPagination] = useState(null)
  const [vendorSearchText, setVendorSearchText] = useState('')
  const [vendorSearch, setVendorSearch] = useState('')
  const [vendorPage, setVendorPage] = useState(1)
  const [selectedVendor, setSelectedVendor] = useState(() => purchaseOrder
    ? { _id: String(purchaseOrder.vendor), name: purchaseOrder.vendorSnapshot.name }
    : null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pendingIdempotencyRequest = useRef(null)

  useEffect(() => {
    let active = true
    const params = {
      status: 'active',
      page: vendorPage,
      limit: 20,
      sortBy: 'name',
      sortOrder: 'asc',
    }
    if (vendorSearch) params.search = vendorSearch
    api
      .get('/vendors', { params })
      .then(({ data }) => {
        if (active) {
          setVendors(data.vendors)
          setVendorPagination(data.pagination)
          setSelectedVendor((current) =>
            data.vendors.find((vendor) => vendor._id === current?._id) || current,
          )
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load active vendors.')
        }
      })
      .finally(() => {
        if (active) setVendorsLoading(false)
      })
    return () => {
      active = false
    }
  }, [vendorPage, vendorSearch])

  const taxRateBps = parseTaxPercent(values.taxPercent)
  const preview = useMemo(
    () => calculatePreview(values.lineItems, taxRateBps ?? 0),
    [values.lineItems, taxRateBps],
  )

  function updateField(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
  }

  function applyVendorSearch() {
    const nextSearch = vendorSearchText.trim()
    if (nextSearch === vendorSearch && vendorPage === 1) return
    setVendorsLoading(true)
    setVendorPage(1)
    setVendorSearch(nextSearch)
  }

  function selectVendor(event) {
    const vendorId = event.target.value
    setValues((current) => ({ ...current, vendorId }))
    const vendor = vendors.find((item) => item._id === vendorId)
    if (vendor) setSelectedVendor(vendor)
  }

  function updateLine(index, field, value) {
    setValues((current) => ({
      ...current,
      lineItems: current.lineItems.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    }))
  }

  function addLine() {
    if (values.lineItems.length < MAX_LINE_ITEMS) {
      setValues((current) => ({
        ...current,
        lineItems: [...current.lineItems, { description: '', quantity: '1', unitPrice: '' }],
      }))
    }
  }

  function removeLine(index) {
    if (values.lineItems.length > 1) {
      setValues((current) => ({
        ...current,
        lineItems: current.lineItems.filter((_, itemIndex) => itemIndex !== index),
      }))
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const parsedTaxRate = parseTaxPercent(values.taxPercent)
    const lineItems = values.lineItems.map((item) => ({
      description: item.description.trim(),
      quantity: Number(item.quantity),
      unitPricePaise: parseRupees(item.unitPrice),
    }))

    if (!values.vendorId) {
      setError('Select a vendor for this purchase order.')
      return
    }
    if (parsedTaxRate === null) {
      setError('Tax rate must be between 0% and 100%, with at most two decimal places.')
      return
    }
    if (lineItems.some((item) =>
      !item.description ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_QUANTITY ||
      item.unitPricePaise === null
    )) {
      setError('Enter a description, quantity from 1 to 10,000, and a valid INR unit price for each line.')
      return
    }
    if (preview.total > MAX_TOTAL_PAISE || !Number.isSafeInteger(preview.total)) {
      setError('The calculated total exceeds the supported maximum.')
      return
    }

    const payload = {
      vendorId: values.vendorId,
      lineItems,
      taxRateBps: parsedTaxRate,
      expectedDeliveryDate: values.expectedDeliveryDate || null,
      notes: values.notes.trim(),
    }

    setSaving(true)
    try {
      if (purchaseOrder) {
        await api.patch(`/purchase-orders/${purchaseOrder._id}`, {
          ...payload,
          version: purchaseOrder.__v,
        })
      } else {
        payload.orderDate = values.orderDate
        await api.post('/purchase-orders', payload, {
          headers: {
            'Idempotency-Key': await idempotencyKeyForPayload(
              pendingIdempotencyRequest,
              payload,
              user._id,
            ),
          },
        })
        clearPendingIdempotencyKey(pendingIdempotencyRequest, user._id)
      }
      onSaved()
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        (requestError.name === 'IdempotencyStorageError'
          ? requestError.message
          : 'Unable to save the purchase order.'),
      )
    } finally {
      setSaving(false)
    }
  }

  const selectedVendorOnPage = vendors.some((vendor) => vendor._id === values.vendorId)

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-slate-950/40 p-4" role="presentation">
      <section
        aria-labelledby="purchase-order-form-title"
        aria-modal="true"
        className="mx-auto my-6 w-full max-w-4xl rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5">
          <div>
            <p className="text-sm font-medium text-indigo-600">Purchase order</p>
            <h2 className="mt-1 text-xl font-semibold" id="purchase-order-form-title">
              {purchaseOrder ? `Edit ${purchaseOrder.poNumber}` : 'Create purchase order'}
            </h2>
          </div>
          <button
            aria-label="Close form"
            className="rounded-lg px-3 py-1 text-slate-500 hover:bg-slate-100"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>

        <form className="space-y-6 p-6" onSubmit={handleSubmit}>
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Vendor *
              <div className="mt-1.5 space-y-2">
                <div className="flex gap-2">
                  <input
                    aria-label="Search active vendors"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                    maxLength={100}
                    onChange={(event) => setVendorSearchText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        applyVendorSearch()
                      }
                    }}
                    placeholder="Search vendors"
                    value={vendorSearchText}
                  />
                  <button
                    aria-label="Search vendors"
                    className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
                    onClick={applyVendorSearch}
                    type="button"
                  >
                    <Search size={16} aria-hidden="true" />
                  </button>
                </div>
                <select
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                  disabled={vendorsLoading}
                  onChange={selectVendor}
                  name="vendorId"
                  required
                  value={values.vendorId}
                >
                  <option value="">{vendorsLoading ? 'Loading vendors…' : 'Select an active vendor'}</option>
                  {values.vendorId && selectedVendor && !selectedVendorOnPage && (
                    <option value={values.vendorId}>{selectedVendor.name} (current selection)</option>
                  )}
                  {vendors.map((vendor) => (
                    <option key={vendor._id} value={vendor._id}>{vendor.name}</option>
                  ))}
                </select>
                {vendorPagination?.pages > 1 && (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Vendor page {vendorPage} of {vendorPagination.pages}</span>
                    <div className="flex gap-1">
                      <button
                        aria-label="Previous vendor page"
                        className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40"
                        disabled={vendorsLoading || vendorPage <= 1}
                        onClick={() => {
                          setVendorsLoading(true)
                          setVendorPage((current) => current - 1)
                        }}
                        type="button"
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                      </button>
                      <button
                        aria-label="Next vendor page"
                        className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40"
                        disabled={vendorsLoading || vendorPage >= vendorPagination.pages}
                        onClick={() => {
                          setVendorsLoading(true)
                          setVendorPage((current) => current + 1)
                        }}
                        type="button"
                      >
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Order date *
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                disabled={Boolean(purchaseOrder)}
                name="orderDate"
                onChange={updateField}
                required
                type="date"
                value={values.orderDate}
              />
              {purchaseOrder && (
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  Order date is fixed after creation.
                </span>
              )}
            </label>
            <label className="text-sm font-medium text-slate-700">
              Expected delivery
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                min={values.orderDate}
                name="expectedDeliveryDate"
                onChange={updateField}
                type="date"
                value={values.expectedDeliveryDate}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Tax rate (%)
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                inputMode="decimal"
                max="100"
                min="0"
                name="taxPercent"
                onChange={updateField}
                pattern="[0-9]{1,3}([.][0-9]{0,2})?"
                placeholder="0.00"
                type="text"
                value={values.taxPercent}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Up to 100%; rounded half-up to the nearest paise.
              </span>
            </label>
          </div>

          <section className="rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="font-semibold text-slate-900">Line items</h3>
                <p className="mt-1 text-xs text-slate-500">Enter prices in INR; amounts are stored and calculated in paise.</p>
              </div>
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                disabled={values.lineItems.length >= MAX_LINE_ITEMS}
                onClick={addLine}
                type="button"
              >
                <Plus size={15} aria-hidden="true" />
                Add line
              </button>
            </div>
            <div className="space-y-3 p-4">
              {values.lineItems.map((item, index) => (
                <div className="grid gap-3 md:grid-cols-[minmax(180px,1fr)_120px_160px_40px]" key={index}>
                  <label className="text-xs font-medium text-slate-600">
                    Description
                    <input
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                      maxLength={200}
                      onChange={(event) => updateLine(index, 'description', event.target.value)}
                      required
                      value={item.description}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Quantity
                    <input
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                      max={MAX_QUANTITY}
                      min="1"
                      onChange={(event) => updateLine(index, 'quantity', event.target.value)}
                      required
                      step="1"
                      type="number"
                      value={item.quantity}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Unit price (INR)
                    <input
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                      inputMode="decimal"
                      onChange={(event) => updateLine(index, 'unitPrice', event.target.value)}
                      pattern="[0-9]{1,8}([.][0-9]{0,2})?"
                      placeholder="0.00"
                      required
                      value={item.unitPrice}
                    />
                  </label>
                  <button
                    aria-label={`Remove line ${index + 1}`}
                    className="mt-5 grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                    disabled={values.lineItems.length <= 1}
                    onClick={() => removeLine(index)}
                    type="button"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <label className="block text-sm font-medium text-slate-700">
            Notes
            <textarea
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
              maxLength={2000}
              name="notes"
              onChange={updateField}
              rows={3}
              value={values.notes}
            />
          </label>

          <section aria-label="Estimated totals" className="rounded-xl bg-slate-50 p-4">
            <div className="flex justify-between py-1.5 text-sm text-slate-600">
              <span>Estimated subtotal</span><span>{formatPaise(preview.subtotal)}</span>
            </div>
            <div className="flex justify-between py-1.5 text-sm text-slate-600">
              <span>Estimated tax</span><span>{formatPaise(preview.tax)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-slate-200 pt-3 font-semibold text-slate-900">
              <span>Estimated total</span><span>{formatPaise(preview.total)}</span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Preview only. The server validates each line and recalculates all totals before saving.
            </p>
          </section>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
            <button
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving || vendorsLoading}
              type="submit"
            >
              {saving ? 'Saving…' : purchaseOrder ? 'Save changes' : 'Create draft'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default PurchaseOrderForm
