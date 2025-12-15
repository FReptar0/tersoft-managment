import { z } from "zod"

// Activity form validation schema
export const activityFormSchema = z.object({
  day: z.number().min(1, "El día debe ser mayor a 0").max(31, "El día debe ser menor o igual a 31").nullable(),
  description: z.string().min(1, "La descripción es requerida").max(1000, "La descripción no puede exceder 1000 caracteres"),
  contactName: z.string().min(1, "El nombre del contacto es requerido").max(255, "El nombre no puede exceder 255 caracteres"),
  hours: z.number().min(0.01, "Las horas deben ser mayor a 0").max(24, "Las horas no pueden exceder 24"),
  status: z.enum(["EN_PROCESO", "COMPLETADO"])
})

export type ActivityFormData = z.infer<typeof activityFormSchema>

// Contact form validation schema
export const contactFormSchema = z.object({
  name: z.string().min(1, "El nombre es requerido").max(255, "El nombre no puede exceder 255 caracteres"),
  email: z.string().email("Email inválido").optional().or(z.literal("")),
  phone: z.string().optional(),
  isPrimary: z.boolean().optional()
})

export type ContactFormData = z.infer<typeof contactFormSchema>

// Report form validation schema
export const reportFormSchema = z.object({
  clientId: z.string().min(1, "El cliente es requerido"),
  projectId: z.string().min(1, "El proyecto es requerido"),
  month: z.number().min(1, "Mes inválido").max(12, "Mes inválido"),
  year: z.number().min(2020, "Año debe ser 2020 o mayor").max(2100, "Año inválido"),
  supportTypes: z.array(z.string()).min(1, "Selecciona al menos un tipo de soporte")
})

export type ReportFormData = z.infer<typeof reportFormSchema>

// Validation helper function
export function validateForm<T>(schema: z.ZodSchema<T>, data: any): {
  success: boolean
  errors: Record<string, string>
  data?: T
} {
  const result = schema.safeParse(data)

  if (result.success) {
    return { success: true, errors: {}, data: result.data }
  }

  const errors: Record<string, string> = {}
  result.error.issues.forEach((issue) => {
    const path = issue.path.join(".")
    errors[path] = issue.message
  })

  return { success: false, errors }
}
