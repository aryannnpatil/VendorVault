const STORAGE_PREFIX = 'vendorvault.purchase-orders.create.'
const fingerprintPattern = /^[a-f0-9]{64}$/
const keyPattern = /^[A-Za-z0-9._:-]{1,128}$/

function createStorageError(message) {
  const error = new Error(message)
  error.name = 'IdempotencyStorageError'
  return error
}

function resolveStorage(storage) {
  if (storage) return storage
  try {
    if (globalThis.sessionStorage) return globalThis.sessionStorage
  } catch {
    throw createStorageError('Session storage is unavailable; enable it to safely submit this purchase order.')
  }
  throw createStorageError('Session storage is unavailable; enable it to safely submit this purchase order.')
}

function storageKeyForUser(userId) {
  const normalizedUserId = String(userId || '').trim()
  if (!normalizedUserId) {
    throw new Error('A signed-in user is required to preserve purchase-order retry state.')
  }
  return `${STORAGE_PREFIX}${encodeURIComponent(normalizedUserId)}`
}

function normalizeText(value) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ')
}

function normalizePayload(payload) {
  return {
    vendorId: String(payload.vendorId).toLowerCase(),
    orderDate: payload.orderDate,
    expectedDeliveryDate: payload.expectedDeliveryDate || null,
    lineItems: payload.lineItems.map(({ description, quantity, unitPricePaise }) => ({
      description: normalizeText(description),
      quantity: Number(quantity),
      unitPricePaise: Number(unitPricePaise),
    })),
    taxRateBps: Number(payload.taxRateBps),
    notes: normalizeText(payload.notes || ''),
    currency: 'INR',
  }
}

async function fingerprintPayload(payload) {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.subtle?.digest) {
    throw new Error('Secure request fingerprinting is unavailable in this browser.')
  }
  const bytes = new TextEncoder().encode(JSON.stringify(normalizePayload(payload)))
  const digest = await cryptoApi.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function readStoredRequest(storage, storageKey) {
  let serialized
  try {
    serialized = storage.getItem(storageKey)
  } catch {
    throw createStorageError('Unable to read purchase-order retry state from session storage.')
  }
  if (serialized === null) return null

  try {
    const stored = JSON.parse(serialized)
    if (
      !stored ||
      typeof stored !== 'object' ||
      Array.isArray(stored) ||
      Object.keys(stored).length !== 2 ||
      typeof stored.key !== 'string' ||
      !keyPattern.test(stored.key) ||
      typeof stored.fingerprint !== 'string' ||
      !fingerprintPattern.test(stored.fingerprint)
    ) {
      throw new TypeError('Invalid purchase-order retry state')
    }
    return { key: stored.key, fingerprint: stored.fingerprint }
  } catch {
    try {
      storage.removeItem(storageKey)
    } catch {
      throw createStorageError('Unable to clear invalid purchase-order retry state from session storage.')
    }
    return null
  }
}

function writeStoredRequest(storage, storageKey, request) {
  try {
    storage.setItem(storageKey, JSON.stringify(request))
  } catch {
    throw createStorageError('Unable to preserve purchase-order retry state in session storage.')
  }
}

export async function idempotencyKeyForPayload(
  pendingRequest,
  payload,
  userId,
  {
    storage: suppliedStorage,
    generateKey = () => globalThis.crypto.randomUUID(),
  } = {},
) {
  const storage = resolveStorage(suppliedStorage)
  const storageKey = storageKeyForUser(userId)
  const fingerprint = await fingerprintPayload(payload)
  const storedRequest = readStoredRequest(storage, storageKey)
  const inMemoryRequest = pendingRequest.current
  const matchingRequest = inMemoryRequest?.userId === String(userId) &&
    inMemoryRequest.fingerprint === fingerprint
    ? inMemoryRequest
    : storedRequest?.fingerprint === fingerprint
      ? storedRequest
      : null
  const request = matchingRequest || { fingerprint, key: generateKey() }
  const scopedRequest = { ...request, userId: String(userId) }

  writeStoredRequest(storage, storageKey, {
    key: scopedRequest.key,
    fingerprint: scopedRequest.fingerprint,
  })
  pendingRequest.current = scopedRequest
  return scopedRequest.key
}

export function clearPendingIdempotencyKey(pendingRequest, userId, { storage: suppliedStorage } = {}) {
  const storage = resolveStorage(suppliedStorage)
  const storageKey = storageKeyForUser(userId)
  try {
    storage.removeItem(storageKey)
  } catch {
    throw createStorageError(
      'The purchase order was created, but its retry key could not be cleared. Retry to safely confirm it.',
    )
  }
  if (pendingRequest.current?.userId === String(userId)) {
    pendingRequest.current = null
  }
}
