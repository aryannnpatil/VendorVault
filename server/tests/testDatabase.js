const path = require('node:path')
const dotenv = require('dotenv')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const { User } = require('../src/models/User')
const Vendor = require('../src/models/Vendor')
const { PurchaseOrder } = require('../src/models/PurchaseOrder')
const PurchaseOrderCounter = require('../src/models/PurchaseOrderCounter')

dotenv.config({ path: path.resolve(__dirname, '../.env') })

process.env.JWT_ACCESS_SECRET = 'test-only-secret-that-is-never-used-outside-tests'
process.env.JWT_ACCESS_TTL_SECONDS = '900'
process.env.NODE_ENV = 'test'

function assertIsolatedDatabase() {
  const { MONGODB_TEST_URI, MONGODB_URI } = process.env

  if (!MONGODB_TEST_URI || !MONGODB_URI) {
    throw new Error('Set both MONGODB_URI and MONGODB_TEST_URI before running integration tests')
  }

  let applicationDatabase
  let testDatabase
  try {
    const appUrl = new URL(MONGODB_URI)
    const testUrl = new URL(MONGODB_TEST_URI)
    applicationDatabase = `${appUrl.hostname}${appUrl.pathname}`
    testDatabase = `${testUrl.hostname}${testUrl.pathname}`
  } catch {
    throw new Error('MongoDB connection strings must be valid before running integration tests')
  }

  if (applicationDatabase === testDatabase) {
    throw new Error('MONGODB_TEST_URI must point to a database separate from MONGODB_URI')
  }
}

async function connectTestDatabase() {
  assertIsolatedDatabase()
  await mongoose.connect(process.env.MONGODB_TEST_URI)
}

async function resetTestData() {
  await PurchaseOrder.deleteMany({})
  await PurchaseOrderCounter.deleteMany({})
  await Vendor.deleteMany({})
  await User.deleteMany({})
  const users = [
    { name: 'Test Admin', email: 'admin@example.test', role: 'admin', isActive: true },
    {
      name: 'Test Manager',
      email: 'manager@example.test',
      role: 'procurement_manager',
      isActive: true,
    },
    { name: 'Test Viewer', email: 'viewer@example.test', role: 'viewer', isActive: true },
    {
      name: 'Inactive Viewer',
      email: 'inactive@example.test',
      role: 'viewer',
      isActive: false,
    },
  ]
  const passwordHash = await bcrypt.hash('test-password-123', 4)
  await User.insertMany(users.map((user) => ({ ...user, passwordHash })))
}

async function disconnectTestDatabase() {
  await mongoose.disconnect()
}

module.exports = { connectTestDatabase, disconnectTestDatabase, resetTestData }
