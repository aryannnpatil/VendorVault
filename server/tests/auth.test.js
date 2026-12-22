const { after, before, beforeEach, describe, it } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const { connectTestDatabase, disconnectTestDatabase, resetTestData } = require('./testDatabase')
const app = require('../src/app')

const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

before(connectTestDatabase)
after(disconnectTestDatabase)
beforeEach(resetTestData)

describe('authentication endpoints', () => {
  it('logs in with valid credentials and sets a secure HttpOnly cookie', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', clientOrigin)
      .send({ email: 'ADMIN@example.test', password: 'test-password-123' })

    assert.equal(response.status, 200)
    assert.equal(response.body.status, 'ok')
    assert.equal(response.body.user.email, 'admin@example.test')
    assert.equal(response.body.user.role, 'admin')
    assert.equal(typeof response.body.csrfToken, 'string')
    assert.equal('passwordHash' in response.body.user, false)
    assert.match(response.headers['set-cookie'][0], /HttpOnly/i)
    assert.match(response.headers['set-cookie'][0], /SameSite=Lax/i)
  })

  it('rejects invalid credentials without disclosing account existence', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', clientOrigin)
      .send({ email: 'missing@example.test', password: 'wrong-password' })

    assert.equal(response.status, 401)
    assert.equal(response.body.message, 'Invalid email or password')
  })

  it('rejects inactive accounts', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', clientOrigin)
      .send({ email: 'inactive@example.test', password: 'test-password-123' })

    assert.equal(response.status, 401)
    assert.equal(response.body.message, 'Invalid email or password')
  })

  it('rejects login requests from an untrusted origin', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://untrusted.example')
      .send({ email: 'admin@example.test', password: 'test-password-123' })

    assert.equal(response.status, 403)
  })

  it('rejects missing and invalid JWT cookies', async () => {
    const missing = await request(app).get('/api/v1/auth/me')
    const invalid = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', 'vendorvault_access=not-a-valid-token')

    assert.equal(missing.status, 401)
    assert.equal(invalid.status, 401)
  })

  it('restores a valid session and returns a safe user projection', async () => {
    const agent = request.agent(app)
    const login = await agent
      .post('/api/v1/auth/login')
      .set('Origin', clientOrigin)
      .send({ email: 'admin@example.test', password: 'test-password-123' })

    const session = await agent.get('/api/v1/auth/me')
    assert.equal(login.status, 200)
    assert.equal(session.status, 200)
    assert.equal(session.body.user.email, 'admin@example.test')
    assert.equal(session.body.csrfToken, login.body.csrfToken)
    assert.equal('passwordHash' in session.body.user, false)
  })

  it('requires CSRF token and trusted origin for logout, then clears the cookie', async () => {
    const agent = request.agent(app)
    const login = await agent
      .post('/api/v1/auth/login')
      .set('Origin', clientOrigin)
      .send({ email: 'admin@example.test', password: 'test-password-123' })

    const rejected = await agent.post('/api/v1/auth/logout').set('Origin', clientOrigin)
    assert.equal(rejected.status, 403)

    const logout = await agent
      .post('/api/v1/auth/logout')
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', login.body.csrfToken)

    assert.equal(logout.status, 200)
    assert.match(logout.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/i)
    const session = await agent.get('/api/v1/auth/me')
    assert.equal(session.status, 401)
  })
})
