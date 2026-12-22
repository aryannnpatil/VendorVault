const cors = require('cors')
const cookieParser = require('cookie-parser')
const express = require('express')
const helmet = require('helmet')
const morgan = require('morgan')
const healthRoutes = require('./routes/healthRoutes')
const authRoutes = require('./modules/auth/authRoutes')
const userRoutes = require('./modules/users/userRoutes')
const vendorRoutes = require('./modules/vendors/vendorRoutes')
const purchaseOrderRoutes = require('./modules/purchaseOrders/purchaseOrderRoutes')
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler')

const app = express()
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(helmet())
app.use(cors({ origin: clientOrigin, credentials: true }))
app.use(morgan('dev'))
app.use(express.json())
app.use(cookieParser())

app.use('/api/v1/health', healthRoutes)
app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/users', userRoutes)
app.use('/api/v1/vendors', vendorRoutes)
app.use('/api/v1/purchase-orders', purchaseOrderRoutes)
app.use(notFoundHandler)
app.use(errorHandler)

module.exports = app
