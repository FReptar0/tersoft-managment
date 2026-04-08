// Support type utilities

import type { LucideIcon } from "lucide-react"
import { Building2, Landmark, Laptop, Phone } from "lucide-react"

export type SupportType = "EN_SITIO" | "EN_TERP" | "REMOTO" | "TEL_EMAIL"

export interface SupportTypeInfo {
  label: string
  description: string
  icon: LucideIcon
  color: string
}

export const supportTypeData: Record<SupportType, SupportTypeInfo> = {
  EN_SITIO: {
    label: "En Sitio",
    description: "Soporte presencial en las instalaciones del cliente",
    icon: Building2,
    color: "bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-900/50"
  },
  EN_TERP: {
    label: "En TERP",
    description: "Soporte realizado en oficinas de TERP",
    icon: Landmark,
    color: "bg-purple-100 text-purple-700 hover:bg-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:hover:bg-purple-900/50"
  },
  REMOTO: {
    label: "Remoto",
    description: "Soporte realizado remotamente (VPN, escritorio remoto)",
    icon: Laptop,
    color: "bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400 dark:hover:bg-green-900/50"
  },
  TEL_EMAIL: {
    label: "Tel/Email",
    description: "Soporte telefónico o por correo electrónico",
    icon: Phone,
    color: "bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50"
  }
}

/**
 * Formats a support type code to a human-readable label
 * @param type - The support type code (e.g., "EN_SITIO")
 * @returns Formatted label (e.g., "En Sitio")
 */
export function formatSupportType(type: string): string {
  if (type in supportTypeData) {
    return supportTypeData[type as SupportType].label
  }
  // Fallback: capitalize and replace underscores
  return type
    .split("_")
    .map(word => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ")
}

/**
 * Gets the full information for a support type
 * @param type - The support type code
 * @returns Support type information including label, description, icon, and color
 */
export function getSupportTypeInfo(type: string): SupportTypeInfo | null {
  if (type in supportTypeData) {
    return supportTypeData[type as SupportType]
  }
  return null
}

/**
 * Gets all support types as an array
 * @returns Array of support type codes
 */
export function getAllSupportTypes(): SupportType[] {
  return Object.keys(supportTypeData) as SupportType[]
}
