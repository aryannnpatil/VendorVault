require('dotenv').config()

const app = require('./app')
const { getAuthConfig } = require('./config/auth')
const connectDatabase = require('./config/db')

const port = Number(process.env.PORT) || 5000

async function startServer() {
  try {
    getAuthConfig()
    await connectDatabase()

    app.listen(port, () => {
      console.log(`VendorVault API listening on port ${port}`)
    })
  } catch (error) {
    console.error(
      'VendorVault API startup failed; check server configuration and MongoDB connectivity.',
    )
    process.exitCode = 1
  }
}

startServer()
