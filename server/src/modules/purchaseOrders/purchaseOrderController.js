const purchaseOrderService = require('./purchaseOrderService')

function handleAsync(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const createPurchaseOrder = handleAsync(async (req, res) => {
  const result = await purchaseOrderService.createPurchaseOrder(
    req.body,
    req.user._id,
    req.get('idempotency-key'),
  )
  res.status(result.replayed ? 200 : 201).json({
    status: 'ok',
    purchaseOrder: result.purchaseOrder,
    replayed: result.replayed,
  })
})

const listPurchaseOrders = handleAsync(async (req, res) => {
  purchaseOrderService.validateListFilters(req.query)
  const result = await purchaseOrderService.listPurchaseOrders(req.query)
  res.json({ status: 'ok', ...result })
})

const getPurchaseOrder = handleAsync(async (req, res) => {
  const purchaseOrder = await purchaseOrderService.getPurchaseOrderById(req.params.id)
  res.json({ status: 'ok', purchaseOrder })
})

const updatePurchaseOrder = handleAsync(async (req, res) => {
  const { version, ...changes } = req.body
  const purchaseOrder = await purchaseOrderService.updatePurchaseOrder(
    req.params.id,
    version,
    changes,
    req.user._id,
  )
  res.json({ status: 'ok', purchaseOrder })
})

function transition(action) {
  return handleAsync(async (req, res) => {
    const purchaseOrder = await purchaseOrderService.applyTransition(
      req.params.id,
      action,
      req.user,
      req.body.version,
      req.body.reason,
    )
    res.json({ status: 'ok', purchaseOrder })
  })
}

const cancelPurchaseOrder = handleAsync(async (req, res) => {
  const purchaseOrder = await purchaseOrderService.cancelPurchaseOrder(
    req.params.id,
    req.user,
    req.body.version,
    req.body.reason,
  )
  res.json({ status: 'ok', purchaseOrder })
})

module.exports = {
  cancelPurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrder,
  listPurchaseOrders,
  rejectPurchaseOrder: transition('reject'),
  submitPurchaseOrder: transition('submit'),
  approvePurchaseOrder: transition('approve'),
  reopenPurchaseOrder: transition('reopen'),
  markPurchaseOrderOrdered: transition('mark-ordered'),
  receivePurchaseOrder: transition('receive'),
  updatePurchaseOrder,
}
