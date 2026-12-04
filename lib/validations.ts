import { z } from "zod"
import { UserRole, ClientType, SupportType, ActivityStatus } from "@prisma/client"

// Report validation schemas
export const createReportSchema = z.object({
  clientId: z.string().cuid("Invalid client ID format"),
  projectId: z.string().cuid("Invalid project ID format"),
  month: z.number().int().min(1, "Month must be between 1 and 12").max(12, "Month must be between 1 and 12"),
  year: z.number().int().min(2020, "Year must be 2020 or later").max(2100, "Year must be 2100 or earlier"),
  supportTypes: z.array(z.nativeEnum(SupportType)).optional(),
})

export const updateReportSchema = z.object({
  supportTypes: z.array(z.nativeEnum(SupportType)).optional(),
  // nullish (not optional): the column is nullable and the client autosave
  // sends `observations: null` when the field is empty. `.optional()` accepts
  // only `string | undefined`, so a null payload fails validation with a 400 —
  // which silently blocked persisting supportTypes and made publish reject the
  // report for "no support types". See report detail autosave (PUT).
  observations: z.string().nullish(),
  month: z.number().int().min(1, "Month must be between 1 and 12").max(12, "Month must be between 1 and 12").optional(),
  year: z.number().int().min(2020, "Year must be 2020 or later").max(2100, "Year must be 2100 or earlier").optional(),
})

// Activity validation schemas
export const createActivitySchema = z.object({
  monthlyReportId: z.string().cuid("Invalid report ID format"),
  day: z.number().int().min(1).max(31).optional().nullable(),
  description: z.string().min(1, "Description is required").max(1000, "Description must be less than 1000 characters"),
  contactName: z.string().min(1, "Contact name is required").max(255, "Contact name must be less than 255 characters"),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)").optional().nullable(),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)").optional().nullable(),
  hours: z.number().min(0, "Hours must be positive").max(24, "Hours must be 24 or less"),
  status: z.nativeEnum(ActivityStatus).optional(),
})

export const updateActivitySchema = z.object({
  day: z.number().int().min(1).max(31).optional().nullable(),
  description: z.string().min(1).max(1000).optional(),
  contactName: z.string().min(1).max(255).optional(),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional().nullable(),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional().nullable(),
  hours: z.number().min(0).max(24).optional(),
  status: z.nativeEnum(ActivityStatus).optional(),
})

// Client validation schemas
export const createClientSchema = z.object({
  name: z.string().min(1, "Name is required").max(255, "Name must be less than 255 characters"),
  type: z.nativeEnum(ClientType),
  email: z.union([
    z.string().email("Invalid email format"),
    z.literal(""),
    z.null(),
  ]).optional(),
  phone: z.union([
    z.string().min(1).max(50),
    z.literal(""),
    z.null(),
  ]).optional(),
})

export const updateClientSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  type: z.nativeEnum(ClientType).optional(),
  email: z.union([
    z.string().email("Invalid email format"),
    z.literal(""),
    z.null(),
  ]).optional(),
  phone: z.union([
    z.string().min(1).max(50),
    z.literal(""),
    z.null(),
  ]).optional(),
})

// Contact validation schemas
export const createContactSchema = z.object({
  clientId: z.string().cuid("Invalid client ID format"),
  name: z.string().min(1, "Name is required").max(255, "Name must be less than 255 characters"),
  email: z.union([
    z.string().email("Invalid email format"),
    z.literal(""),
    z.null(),
  ]).optional(),
  phone: z.union([
    z.string().min(1).max(50),
    z.literal(""),
    z.null(),
  ]).optional(),
  isPrimary: z.boolean().optional(),
}).refine(
  (data) => {
    // At least one of email or phone must be provided and non-empty
    const hasEmail = data.email && data.email !== ""
    const hasPhone = data.phone && data.phone !== ""
    return hasEmail || hasPhone
  },
  {
    message: "At least email or phone number is required",
    path: ["email"], // Show error on email field
  }
)

export const updateContactSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.union([
    z.string().email("Invalid email format"),
    z.literal(""),
    z.null(),
  ]).optional(),
  phone: z.union([
    z.string().min(1).max(50),
    z.literal(""),
    z.null(),
  ]).optional(),
  isPrimary: z.boolean().optional(),
}).refine(
  (data) => {
    // If both email and phone are provided, at least one must be non-empty
    if (data.email !== undefined || data.phone !== undefined) {
      const hasEmail = data.email && data.email !== ""
      const hasPhone = data.phone && data.phone !== ""
      return hasEmail || hasPhone
    }
    return true // If neither is being updated, it's valid
  },
  {
    message: "At least email or phone number is required",
    path: ["email"],
  }
)

// User validation schemas
export const createUserSchema = z.object({
  name: z.string().min(1, "Name is required").max(255, "Name must be less than 255 characters"),
  email: z.string().email("Invalid email format"),
  role: z.nativeEnum(UserRole),
  password: z.string().min(6, "Password must be at least 6 characters").optional(),
})

export const updateUserSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
  role: z.nativeEnum(UserRole).optional(),
  password: z.string().min(6).optional(),
})

// Project validation schemas
export const createProjectSchema = z.object({
  clientId: z.string().cuid("Invalid client ID format"),
  name: z.string().min(1, "Name is required").max(255, "Name must be less than 255 characters"),
  description: z.string().max(1000, "Description must be less than 1000 characters").optional().nullable(),
})

export const updateProjectSchema = z.object({
  clientId: z.string().cuid().optional(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional().nullable(),
})

// API token validation schemas
export const createApiTokenSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "El nombre debe tener menos de 100 caracteres"),
  // Days until expiry. Omit or null for a token that does not expire.
  expiresInDays: z.number().int().min(1).max(365).nullish(),
})
