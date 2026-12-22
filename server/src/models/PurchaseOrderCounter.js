const mongoose = require('mongoose')

const counterSchema = new mongoose.Schema(
  {
    year: {
      type: Number,
      required: true,
      min: 0,
      max: 9999,
      validate: Number.isSafeInteger,
    },
    sequence: {
      type: Number,
      required: true,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      validate: Number.isSafeInteger,
    },
  },
  { timestamps: true },
)

counterSchema.index({ year: 1 }, { unique: true })

counterSchema.statics.allocateSequence = async function allocateSequence(year) {
  if (!Number.isSafeInteger(year) || year < 0 || year > 9999) {
    throw new TypeError('Purchase order counter year must be a four-digit integer')
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await this.findOneAndUpdate(
        { year },
        { $setOnInsert: { year, sequence: 0 } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: false },
      )
    } catch (error) {
      if (error.code !== 11000 || attempt === 2) throw error
      continue
    }

    const counter = await this.findOneAndUpdate(
      { year, sequence: { $lt: Number.MAX_SAFE_INTEGER } },
      { $inc: { sequence: 1 } },
      { returnDocument: 'after', runValidators: true, setDefaultsOnInsert: false },
    )
    if (!counter) {
      throw new RangeError('Purchase order sequence exceeds the safe integer range')
    }

    return counter.sequence
  }

  throw new Error('Unable to allocate purchase order sequence')
}

module.exports = mongoose.model('PurchaseOrderCounter', counterSchema)
