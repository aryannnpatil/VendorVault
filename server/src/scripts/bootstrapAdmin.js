const path = require('node:path')
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') })

const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const { User } = require('../models/User')

async function bootstrapAdmin() {
  const { BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, MONGODB_URI } =
    process.env

  if (!BOOTSTRAP_ADMIN_NAME || !BOOTSTRAP_ADMIN_EMAIL || !BOOTSTRAP_ADMIN_PASSWORD) {
    throw new Error('Bootstrap admin name, email, and password environment variables are required')
  }

  if (BOOTSTRAP_ADMIN_PASSWORD.length < 12 || BOOTSTRAP_ADMIN_PASSWORD.length > 128) {
    throw new Error('Bootstrap admin password must be between 12 and 128 characters')
  }

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is required to connect to MongoDB')
  }

  await mongoose.connect(MONGODB_URI)
  const existingAdmin = await User.exists({ role: 'admin' })

  if (existingAdmin) {
    throw new Error('An administrator already exists; bootstrap will not replace it')
  }

  const email = BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase()
  const existingUser = await User.exists({ email })

  if (existingUser) {
    throw new Error('A user with the bootstrap email already exists')
  }

  const passwordHash = await bcrypt.hash(BOOTSTRAP_ADMIN_PASSWORD, 12)
  await User.create({
    name: BOOTSTRAP_ADMIN_NAME.trim(),
    email,
    passwordHash,
    role: 'admin',
    isActive: true,
  })
  console.log('Initial administrator created')
}

bootstrapAdmin()
  .catch((error) => {
    if (error.message.startsWith('Bootstrap admin') ||
        error.message.startsWith('Bootstrap admin password') ||
        error.message.startsWith('MONGODB_URI') ||
        error.message.startsWith('An administrator') ||
        error.message.startsWith('A user with')) {
      console.error('Administrator bootstrap failed:', error.message)
    } else {
      console.error('Administrator bootstrap failed; check configuration, connectivity, and inputs.')
    }
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })
