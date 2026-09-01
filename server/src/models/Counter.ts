import { Schema, model } from 'mongoose'

/**
 * Atomic sequence generator. Used for human-readable order numbers (DN-2026-000001)
 * so customers never see a raw ObjectId.
 */
const counterSchema = new Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false },
)

export const Counter = model('Counter', counterSchema, 'counters')

export async function nextSequence(key: string): Promise<number> {
  const doc = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean()
  return doc!.seq
}
