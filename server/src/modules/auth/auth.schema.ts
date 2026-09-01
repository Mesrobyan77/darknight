import { z } from 'zod'

/**
 * Armenian mobile and landline formats, with or without the +374 country code.
 * Accepts: +37477123456, 0037477123456, 077123456, 077 12 34 56, 010-12-34-56
 */
export const armenianPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ''))
  .refine((v) => /^(\+374|00374|0)?[1-9]\d{7}$/.test(v), {
    message: 'Enter a valid Armenian phone number, for example 077 12 34 56',
  })
  .transform((v) => {
    const digits = v.replace(/^(\+374|00374|0)/, '')
    return '+374' + digits
  })

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .refine((v) => /[a-z]/i.test(v), 'Password must contain a letter')
  .refine((v) => /\d/.test(v), 'Password must contain a number')

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: passwordSchema,
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  phone: armenianPhone.optional(),
})

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: armenianPhone.optional(),
  preferences: z
    .object({
      theme: z.enum(['system', 'light', 'dark']).optional(),
      language: z.enum(['hy', 'en']).optional(),
    })
    .optional(),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Your current password is required'),
  newPassword: passwordSchema,
})

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
