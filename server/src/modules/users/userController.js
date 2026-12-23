const userService = require('./userService')

function handleAsync(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const createUser = handleAsync(async (req, res) => {
  const user = await userService.createUser(req.body)
  res.status(201).json({ status: 'ok', user })
})

const listUsers = handleAsync(async (req, res) => {
  const page = req.query.page || 1
  const limit = req.query.limit || 20
  const result = await userService.listUsers(page, limit)
  res.json({ status: 'ok', ...result })
})

const updateUserDetails = handleAsync(async (req, res) => {
  const user = await userService.updateUserDetails(req.params.id, req.body)
  res.json({ status: 'ok', user })
})

const changeUserRole = handleAsync(async (req, res) => {
  const user = await userService.changeUserRole(
    req.params.id,
    req.body.role,
    req.user._id.toString(),
  )
  res.json({ status: 'ok', user })
})

const updateUserStatus = handleAsync(async (req, res) => {
  const user = await userService.updateUserStatus(req.params.id, req.body.isActive)
  res.json({ status: 'ok', user })
})

module.exports = {
  changeUserRole,
  createUser,
  listUsers,
  updateUserDetails,
  updateUserStatus,
}
