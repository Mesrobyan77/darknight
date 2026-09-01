import { Schema, model, type Types } from 'mongoose'

export const ADMIN_PERMISSIONS = [
  'orders:read',
  'orders:write',
  'products:read',
  'products:write',
  'inventory:read',
  'inventory:write',
  'designs:read',
  'production:read',
  'production:write',
  'customers:read',
  'analytics:read',
  'settings:write',
  'users:write',
] as const
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number]

/** Full permission set, granted to the ADMIN role. */
export const ALL_PERMISSIONS: AdminPermission[] = [...ADMIN_PERMISSIONS]

/** Operational access for MANAGER: no settings and no user management. */
export const MANAGER_PERMISSIONS: AdminPermission[] = [
  'orders:read',
  'orders:write',
  'products:read',
  'products:write',
  'inventory:read',
  'inventory:write',
  'designs:read',
  'production:read',
  'production:write',
  'customers:read',
  'analytics:read',
]

export interface IAdminUser {
  _id: Types.ObjectId
  userId: Types.ObjectId
  permissions: AdminPermission[]
  note?: string
  lastLoginAt?: Date
  createdAt: Date
  updatedAt: Date
}

const adminUserSchema = new Schema<IAdminUser>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    permissions: { type: [String], enum: ADMIN_PERMISSIONS, default: [] },
    note: String,
    lastLoginAt: Date,
  },
  { timestamps: true },
)

export const AdminUser = model<IAdminUser>('AdminUser', adminUserSchema, 'adminUsers')
