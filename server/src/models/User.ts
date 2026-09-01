import { Schema, model, type HydratedDocument, type Types } from 'mongoose'
import bcrypt from 'bcryptjs'
import { USER_ROLES, type UserRole } from '../types/enums.js'

export interface UserSession {
  /** SHA-256 of the refresh token. Raw refresh tokens are never persisted. */
  tokenHash: string
  userAgent?: string
  ip?: string
  createdAt: Date
  expiresAt: Date
}

export interface IUser {
  _id: Types.ObjectId
  email: string
  phone?: string
  passwordHash: string
  firstName: string
  lastName: string
  role: UserRole
  avatar?: string
  isActive: boolean
  preferences: { theme: 'system' | 'light' | 'dark'; language: 'hy' | 'en' }
  sessions: UserSession[]
  lastLoginAt?: Date
  createdAt: Date
  updatedAt: Date
}

const sessionSchema = new Schema<UserSession>(
  {
    tokenHash: { type: String, required: true },
    userAgent: String,
    ip: String,
    createdAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, required: true },
  },
  { _id: false },
)

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    phone: { type: String, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, enum: USER_ROLES, default: 'CUSTOMER', index: true },
    avatar: String,
    isActive: { type: Boolean, default: true, index: true },
    preferences: {
      theme: { type: String, enum: ['system', 'light', 'dark'], default: 'dark' },
      language: { type: String, enum: ['hy', 'en'], default: 'hy' },
    },
    sessions: { type: [sessionSchema], default: [], select: false },
    lastLoginAt: Date,
  },
  { timestamps: true },
)

userSchema.index({ role: 1, isActive: 1 })
userSchema.index({ createdAt: -1 })

/** Never leak the password hash or session material through JSON serialization. */
userSchema.set('toJSON', {
  transform(_doc, ret) {
    const output = ret as unknown as Record<string, unknown>
    delete output.passwordHash
    delete output.sessions
    delete output.__v
    return output
  },
})

export type UserDoc = HydratedDocument<IUser>
export const User = model<IUser>('User', userSchema, 'users')

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12)
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}
