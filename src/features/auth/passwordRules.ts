import { z } from 'zod';

/** Mirrors the backend PasswordPolicy so users see problems before submitting. */
export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { id: 'letter', label: 'At least one letter', test: (v: string) => /\p{L}/u.test(v) },
  { id: 'number', label: 'At least one number', test: (v: string) => /\p{Nd}/u.test(v) },
] as const;

export const newPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Password is too long')
  .refine((v) => /\p{L}/u.test(v), 'Password must contain at least one letter')
  .refine((v) => /\p{Nd}/u.test(v), 'Password must contain at least one number');
