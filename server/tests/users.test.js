const { after, before, beforeEach, describe, it } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const { connectTestDatabase, disconnectTestDatabase, resetTestData } = require('./testDatabase')
const app = require('../src/app')

const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

before(connectTestDatabase)
after(disconnectTestDatabase)
beforeEach(resetTestData)

async function loginAs(email) {
  const agent = request.agent(app)
  const response = await agent
    .post('/api/v1/auth/login')
    .set('Origin', clientOrigin)
    .send({ email, password: 'test-password-123' })

  assert.equal(response.status, 200)
  return { agent, csrfToken: response.body.csrfToken }
}

describe('admin user management', () => {
  it('denies user listing to a procurement manager', async () => {
    const { agent } = await loginAs('manager@example.test')
    const response = await agent.get('/api/v1/users')
    assert.equal(response.status, 403)
  })

  it('allows admins to create users and never returns password hashes', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const response = await agent
      .post('/api/v1/users')
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'New Viewer',
        email: 'new-viewer@example.test',
        password: 'new-user-password-123',
        role: 'viewer',
      })

    assert.equal(response.status, 201)
    assert.equal(response.body.user.email, 'new-viewer@example.test')
    assert.equal(response.body.user.role, 'viewer')
    assert.equal('passwordHash' in response.body.user, false)
  })

  it('returns a paginated safe user list to admins', async () => {
    const { agent } = await loginAs('admin@example.test')
    const response = await agent.get('/api/v1/users?page=1&limit=2')

    assert.equal(response.status, 200)
    assert.equal(response.body.users.length, 2)
    assert.equal(response.body.pagination.total, 4)
    assert.equal(response.body.users.some((user) => 'passwordHash' in user), false)
  })

  it('prevents an administrator from changing their own role', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const adminId = (await agent.get('/api/v1/auth/me')).body.user.id
    const response = await agent
      .patch(`/api/v1/users/${adminId}/role`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ role: 'viewer' })

    assert.equal(response.status, 403)
    assert.equal(response.body.message, 'You cannot change your own role')
  })

  it('prevents deactivating the last active administrator', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const adminId = (await agent.get('/api/v1/auth/me')).body.user.id
    const response = await agent
      .patch(`/api/v1/users/${adminId}/status`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ isActive: false })

    assert.equal(response.status, 409)
    assert.equal(response.body.message, 'The last active administrator cannot be removed')
  })

  it('rejects invalid pagination and unexpected profile fields', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const invalidPage = await agent.get('/api/v1/users?page=0')
    const user = (await agent.get('/api/v1/users')).body.users[0]
    const unsafeUpdate = await agent
      .patch(`/api/v1/users/${user.id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ role: 'admin' })

    assert.equal(invalidPage.status, 400)
    assert.equal(unsafeUpdate.status, 400)
  })
})
