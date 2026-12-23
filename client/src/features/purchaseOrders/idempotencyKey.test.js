import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clearPendingIdempotencyKey,
  idempotencyKeyForPayload,
} from './idempotencyKey.js'

const userId = 'user-123'
const storageKey = `vendorvault.purchase-orders.create.${userId}`
const payload = {
  vendorId: 'vendor-456',
  orderDate: '2026-03-10',
  expectedDeliveryDate: null,
  lineItems: [{ description: 'Private item', quantity: 2, unitPricePaise: 1250 }],
  taxRateBps: 500,
  notes: 'Private procurement note',
}

function createStorage(initial = {}) {
  const entries = new Map(Object.entries(initial))
  return {
    getItem(key) {
      return entries.has(key) ? entries.get(key) : null
    },
    setItem(key, value) {
      entries.set(key, String(value))
    },
    removeItem(key) {
      entries.delete(key)
    },
  }
}

function createKeyGenerator(keys) {
  let calls = 0
  const generateKey = () => {
    calls += 1
    const key = keys.shift()
    assert.ok(key, 'expected a generated test key')
    return key
  }
  generateKey.calls = () => calls
  return generateKey
}

test('persists only the key and normalized payload fingerprint and recovers after remount', async () => {
  const storage = createStorage()
  const keys = createKeyGenerator(['request-key-1'])
  const firstForm = { current: null }
  const firstKey = await idempotencyKeyForPayload(firstForm, payload, userId, {
    storage,
    generateKey: keys,
  })
  const persisted = JSON.parse(storage.getItem(storageKey))

  assert.deepEqual(Object.keys(persisted).sort(), ['fingerprint', 'key'])
  assert.equal(persisted.key, firstKey)
  assert.match(persisted.fingerprint, /^[a-f0-9]{64}$/)
  assert.equal(storage.getItem(storageKey).includes('Private procurement note'), false)
  assert.equal(storage.getItem(storageKey).includes('Private item'), false)

  const remountedForm = { current: null }
  const retryKey = await idempotencyKeyForPayload(remountedForm, payload, userId, {
    storage,
    generateKey: keys,
  })
  assert.equal(retryKey, firstKey)
  assert.equal(keys.calls(), 1)
})

test('generates a new key for changed payloads but reuses equivalent normalized payloads', async () => {
  const storage = createStorage()
  const pendingRequest = { current: null }
  const keys = createKeyGenerator(['request-key-1', 'request-key-2'])
  const firstKey = await idempotencyKeyForPayload(pendingRequest, payload, userId, {
    storage,
    generateKey: keys,
  })
  const normalizedRetry = await idempotencyKeyForPayload(
    pendingRequest,
    {
      ...payload,
      notes: '  Private   procurement note ',
      lineItems: [{ ...payload.lineItems[0], description: ' Private item ' }],
    },
    userId,
    { storage, generateKey: keys },
  )
  const changedPayloadKey = await idempotencyKeyForPayload(
    pendingRequest,
    { ...payload, notes: 'Changed note' },
    userId,
    { storage, generateKey: keys },
  )

  assert.equal(normalizedRetry, firstKey)
  assert.equal(changedPayloadKey, 'request-key-2')
  assert.equal(keys.calls(), 2)
})

test('clears persisted state after confirmed success and creates a fresh key next time', async () => {
  const storage = createStorage()
  const pendingRequest = { current: null }
  const keys = createKeyGenerator(['request-key-1', 'request-key-2'])
  await idempotencyKeyForPayload(pendingRequest, payload, userId, {
    storage,
    generateKey: keys,
  })

  clearPendingIdempotencyKey(pendingRequest, userId, { storage })
  assert.equal(pendingRequest.current, null)
  assert.equal(storage.getItem(storageKey), null)

  const nextKey = await idempotencyKeyForPayload(pendingRequest, payload, userId, {
    storage,
    generateKey: keys,
  })
  assert.equal(nextKey, 'request-key-2')
})

test('keeps pending keys scoped to the signed-in user', async () => {
  const storage = createStorage()
  const pendingRequest = { current: null }
  const keys = createKeyGenerator(['user-a-key', 'user-b-key'])
  const userAKey = await idempotencyKeyForPayload(pendingRequest, payload, 'user-a', {
    storage,
    generateKey: keys,
  })
  const userBKey = await idempotencyKeyForPayload(pendingRequest, payload, 'user-b', {
    storage,
    generateKey: keys,
  })
  const remountedForm = { current: null }
  const recoveredUserAKey = await idempotencyKeyForPayload(remountedForm, payload, 'user-a', {
    storage,
    generateKey: keys,
  })

  assert.notEqual(userAKey, userBKey)
  assert.equal(recoveredUserAKey, userAKey)
  assert.equal(keys.calls(), 2)
})

test('discards malformed stored data and safely creates a new pending request', async () => {
  for (const malformedValue of [
    '{invalid json',
    JSON.stringify({ key: 'bad-key', fingerprint: 'not-a-fingerprint', privateData: 'discard' }),
  ]) {
    const storage = createStorage({ [storageKey]: malformedValue })
    const pendingRequest = { current: null }
    const key = await idempotencyKeyForPayload(
      pendingRequest,
      payload,
      userId,
      { storage, generateKey: createKeyGenerator(['recovered-key']) },
    )
    const stored = JSON.parse(storage.getItem(storageKey))

    assert.equal(key, 'recovered-key')
    assert.deepEqual(Object.keys(stored).sort(), ['fingerprint', 'key'])
    assert.equal(stored.key, key)
  }
})
