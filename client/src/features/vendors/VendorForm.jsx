import { useState } from 'react'
import api from '../../lib/api'

const emptyAddress = {
  line1: '',
  line2: '',
  city: '',
  region: '',
  postalCode: '',
  country: '',
}

function createInitialValues(vendor) {
  return {
    name: vendor?.name || '',
    contactPerson: vendor?.contactPerson || '',
    email: vendor?.email || '',
    phone: vendor?.phone || '',
    address: { ...emptyAddress, ...vendor?.address },
    category: vendor?.category || '',
    taxId: vendor?.taxId || '',
    paymentTermsDays: String(vendor?.paymentTermsDays ?? 30),
    notes: vendor?.notes || '',
  }
}

function VendorForm({ vendor, onClose, onSaved }) {
  const [values, setValues] = useState(() => createInitialValues(vendor))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function updateField(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
  }

  function updateAddress(event) {
    const { name, value } = event.target
    setValues((current) => ({
      ...current,
      address: { ...current.address, [name]: value },
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')

    const payload = {
      ...values,
      paymentTermsDays: Number(values.paymentTermsDays),
      taxId: values.taxId.trim() || undefined,
    }

    try {
      if (vendor) {
        await api.patch(`/vendors/${vendor._id}`, payload)
      } else {
        await api.post('/vendors', payload)
      }
      onSaved()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save vendor details.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-slate-950/40 p-4" role="presentation">
      <section
        aria-labelledby="vendor-form-title"
        aria-modal="true"
        className="mx-auto my-6 w-full max-w-3xl rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5">
          <div>
            <p className="text-sm font-medium text-indigo-600">Vendor record</p>
            <h2 className="mt-1 text-xl font-semibold" id="vendor-form-title">
              {vendor ? 'Edit vendor' : 'Add vendor'}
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

          <fieldset className="grid gap-4 md:grid-cols-2">
            <legend className="mb-3 text-sm font-semibold text-slate-800">Vendor contact</legend>
            <label className="text-sm font-medium text-slate-700">
              Vendor name *
              <input
                autoComplete="organization"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={150}
                minLength={2}
                name="name"
                onChange={updateField}
                required
                value={values.name}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Contact person *
              <input
                autoComplete="name"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={100}
                minLength={2}
                name="contactPerson"
                onChange={updateField}
                required
                value={values.contactPerson}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Contact email *
              <input
                autoComplete="email"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={254}
                name="email"
                onChange={updateField}
                required
                type="email"
                value={values.email}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Phone *
              <input
                autoComplete="tel"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={30}
                name="phone"
                onChange={updateField}
                pattern="\+?[0-9][0-9\s().-]{5,28}"
                required
                type="tel"
                value={values.phone}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Category *
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={80}
                minLength={2}
                name="category"
                onChange={updateField}
                required
                value={values.category}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              GST / tax ID
              <input
                autoCapitalize="characters"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal uppercase"
                maxLength={50}
                name="taxId"
                onChange={updateField}
                value={values.taxId}
              />
            </label>
          </fieldset>

          <fieldset className="grid gap-4 md:grid-cols-2">
            <legend className="mb-3 text-sm font-semibold text-slate-800">Business address</legend>
            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Address line 1 *
              <input
                autoComplete="address-line1"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={150}
                name="line1"
                onChange={updateAddress}
                required
                value={values.address.line1}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Address line 2
              <input
                autoComplete="address-line2"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={150}
                name="line2"
                onChange={updateAddress}
                value={values.address.line2}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              City *
              <input
                autoComplete="address-level2"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={100}
                name="city"
                onChange={updateAddress}
                required
                value={values.address.city}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              State / region *
              <input
                autoComplete="address-level1"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={100}
                name="region"
                onChange={updateAddress}
                required
                value={values.address.region}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Postal code *
              <input
                autoComplete="postal-code"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={20}
                name="postalCode"
                onChange={updateAddress}
                required
                value={values.address.postalCode}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Country *
              <input
                autoComplete="country-name"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={100}
                name="country"
                onChange={updateAddress}
                required
                value={values.address.country}
              />
            </label>
          </fieldset>

          <fieldset className="grid gap-4 md:grid-cols-2">
            <legend className="mb-3 text-sm font-semibold text-slate-800">Payment details</legend>
            <label className="text-sm font-medium text-slate-700">
              Payment terms (days) *
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                max={365}
                min={0}
                name="paymentTermsDays"
                onChange={updateField}
                required
                type="number"
                value={values.paymentTermsDays}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Notes
              <textarea
                className="mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                maxLength={2000}
                name="notes"
                onChange={updateField}
                value={values.notes}
              />
            </label>
          </fieldset>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
            <button
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? 'Saving…' : vendor ? 'Save changes' : 'Create vendor'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default VendorForm
