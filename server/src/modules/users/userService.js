const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const { User } = require('../../models/User')

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

function createHttpError(statusCode, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

async function createUser({ name, email, password, role }) {
  const passwordHash = await bcrypt.hash(password, 12)
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    isActive: true,
  })

  return toPublicUser(user)
}

async function listUsers(page = 1, limit = 20) {
  const [users, total] = await Promise.all([
    User.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(),
  ])

  return {
    users: users.map(toPublicUser),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  }
}

async function updateUserDetails(id, changes) {
  const user = await User.findByIdAndUpdate(id, changes, {
    new: true,
    runValidators: true,
  })

  if (!user) {
    throw createHttpError(404, 'User not found')
  }

  return toPublicUser(user)
}

async function changeUserRole(id, role, actorId) {
  if (id === actorId) {
    throw createHttpError(403, 'You cannot change your own role')
  }

  return updateAdminSensitiveUser(id, async (user, session) => {
    if (user.role === 'admin' && user.isActive && role !== 'admin') {
      await ensureAnotherActiveAdmin(session)
    }

    user.role = role
    await user.save({ session, validateModifiedOnly: true })
    return toPublicUser(user)
  })
}

async function updateUserStatus(id, isActive) {
  return updateAdminSensitiveUser(id, async (user, session) => {
    if (user.role === 'admin' && user.isActive && !isActive) {
      await ensureAnotherActiveAdmin(session)
    }

    user.isActive = isActive
    await user.save({ session, validateModifiedOnly: true })
    return toPublicUser(user)
  })
}

async function updateAdminSensitiveUser(id, update) {
  const session = await mongoose.startSession()
  let result

  try {
    await session.withTransaction(async () => {
      const lock = await User.findOneAndUpdate(
        { role: 'admin', isActive: true },
        { $set: { updatedAt: new Date() } },
        { sort: { _id: 1 }, returnDocument: 'after', session },
      )

      if (!lock) {
        throw createHttpError(409, 'No active administrator is available')
      }

      const user = await User.findById(id).session(session)
      if (!user) {
        throw createHttpError(404, 'User not found')
      }

      result = await update(user, session)
    })

    return result
  } finally {
    await session.endSession()
  }
}

async function ensureAnotherActiveAdmin(session) {
  const activeAdmins = await User.countDocuments({
    role: 'admin',
    isActive: true,
  }).session(session)

  if (activeAdmins <= 1) {
    throw createHttpError(409, 'The last active administrator cannot be removed')
  }
}

module.exports = {
  changeUserRole,
  createUser,
  listUsers,
  toPublicUser,
  updateUserDetails,
  updateUserStatus,
}
