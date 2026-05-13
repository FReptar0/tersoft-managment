/**
 * Permission system constants and module/action definitions.
 * These define the available modules and actions for the dynamic permission system.
 */

export const MODULES = {
  PROJECTS: "projects",
  REPORTS: "reports",
  ACTIVITIES: "activities",
  CLIENTS: "clients",
  USERS: "users",
  TASKS: "tasks",
  DASHBOARD: "dashboard",
} as const;

export const ACTIONS = {
  // Common actions
  VIEW: "view",
  CREATE: "create",
  EDIT: "edit",
  DELETE: "delete",

  // Projects
  PUBLISH: "publish",
  CONFIRM_COMPLETION: "confirm_completion",
  BULK_SET_TYPE: "bulk_set_type",
  DOWNLOAD_REPORTS: "download_reports",

  // Reports
  DELETE_PUBLISHED: "delete_published",
  UNPUBLISH: "unpublish",
  BULK_ACTIONS: "bulk_actions",
  DOWNLOAD: "download",
  VIEW_AUDIT: "view_audit",

  // Clients
  MANAGE_CONTACTS: "manage_contacts",
  MANAGE_ACCESS: "manage_access",

  // Users
  CHANGE_ROLE: "change_role",
  RESET_PASSWORD: "reset_password",

  // Tasks
  IMPORT: "import",
  REORDER: "reorder",
  MANAGE_COMMENTS: "manage_comments",
  MANAGE_DEPENDENCIES: "manage_dependencies",

  // Dashboard
  VIEW_STATS: "view_stats",
} as const;

export type Module = (typeof MODULES)[keyof typeof MODULES];
export type Action = (typeof ACTIONS)[keyof typeof ACTIONS];

export enum PermissionScope {
  ALL = "ALL",
  OWN = "OWN",
  NONE = "NONE",
}

/**
 * Full permission matrix definition.
 * Maps each module to its available actions.
 */
export const MODULE_ACTIONS: Record<string, string[]> = {
  [MODULES.PROJECTS]: [
    ACTIONS.VIEW,
    ACTIONS.CREATE,
    ACTIONS.EDIT,
    ACTIONS.DELETE,
    ACTIONS.PUBLISH,
    ACTIONS.CONFIRM_COMPLETION,
    ACTIONS.BULK_SET_TYPE,
    ACTIONS.DOWNLOAD_REPORTS,
  ],
  [MODULES.REPORTS]: [
    ACTIONS.VIEW,
    ACTIONS.CREATE,
    ACTIONS.EDIT,
    ACTIONS.DELETE,
    ACTIONS.DELETE_PUBLISHED,
    ACTIONS.PUBLISH,
    ACTIONS.UNPUBLISH,
    ACTIONS.BULK_ACTIONS,
    ACTIONS.DOWNLOAD,
    ACTIONS.VIEW_AUDIT,
  ],
  [MODULES.ACTIVITIES]: [
    ACTIONS.VIEW,
    ACTIONS.CREATE,
    ACTIONS.EDIT,
    ACTIONS.DELETE,
  ],
  [MODULES.CLIENTS]: [
    ACTIONS.VIEW,
    ACTIONS.CREATE,
    ACTIONS.EDIT,
    ACTIONS.DELETE,
    ACTIONS.MANAGE_CONTACTS,
    ACTIONS.MANAGE_ACCESS,
  ],
  [MODULES.USERS]: [
    ACTIONS.VIEW,
    ACTIONS.CREATE,
    ACTIONS.EDIT,
    ACTIONS.DELETE,
    ACTIONS.CHANGE_ROLE,
    ACTIONS.RESET_PASSWORD,
  ],
  [MODULES.TASKS]: [
    ACTIONS.VIEW,
    ACTIONS.CREATE,
    ACTIONS.EDIT,
    ACTIONS.DELETE,
    ACTIONS.IMPORT,
    ACTIONS.REORDER,
    ACTIONS.MANAGE_COMMENTS,
    ACTIONS.MANAGE_DEPENDENCIES,
  ],
  [MODULES.DASHBOARD]: [
    ACTIONS.VIEW,
    ACTIONS.VIEW_STATS,
  ],
};

/**
 * Human-readable descriptions for permissions (Spanish).
 */
export const PERMISSION_DESCRIPTIONS: Record<string, string> = {
  // Projects
  "projects:view": "Ver proyectos",
  "projects:create": "Crear proyectos",
  "projects:edit": "Editar proyectos",
  "projects:delete": "Eliminar proyectos",
  "projects:publish": "Publicar proyectos",
  "projects:confirm_completion": "Confirmar finalización de proyectos",
  "projects:bulk_set_type": "Asignar tipos masivamente",
  "projects:download_reports": "Descargar reportes de proyectos",

  // Reports
  "reports:view": "Ver reportes",
  "reports:create": "Crear reportes",
  "reports:edit": "Editar reportes",
  "reports:delete": "Eliminar reportes",
  "reports:delete_published": "Eliminar reportes publicados",
  "reports:publish": "Publicar reportes",
  "reports:unpublish": "Despublicar reportes",
  "reports:bulk_actions": "Acciones masivas en reportes",
  "reports:download": "Descargar reportes",
  "reports:view_audit": "Ver historial de cambios de reportes",

  // Activities
  "activities:view": "Ver actividades",
  "activities:create": "Crear actividades",
  "activities:edit": "Editar actividades",
  "activities:delete": "Eliminar actividades",

  // Clients
  "clients:view": "Ver clientes",
  "clients:create": "Crear clientes",
  "clients:edit": "Editar clientes",
  "clients:delete": "Eliminar clientes",
  "clients:manage_contacts": "Gestionar contactos",
  "clients:manage_access": "Gestionar acceso de contactos",

  // Users
  "users:view": "Ver usuarios",
  "users:create": "Crear usuarios",
  "users:edit": "Editar usuarios",
  "users:delete": "Eliminar usuarios",
  "users:change_role": "Cambiar rol de usuarios",
  "users:reset_password": "Restablecer contraseñas",

  // Tasks
  "tasks:view": "Ver tareas",
  "tasks:create": "Crear tareas",
  "tasks:edit": "Editar tareas",
  "tasks:delete": "Eliminar tareas",
  "tasks:import": "Importar tareas",
  "tasks:reorder": "Reordenar tareas",
  "tasks:manage_comments": "Gestionar comentarios",
  "tasks:manage_dependencies": "Gestionar dependencias",

  // Dashboard
  "dashboard:view": "Ver dashboard",
  "dashboard:view_stats": "Ver estadísticas",
};

/**
 * Module display names (Spanish).
 */
export const MODULE_LABELS: Record<string, string> = {
  [MODULES.PROJECTS]: "Proyectos",
  [MODULES.REPORTS]: "Reportes",
  [MODULES.ACTIVITIES]: "Actividades",
  [MODULES.CLIENTS]: "Clientes",
  [MODULES.USERS]: "Usuarios",
  [MODULES.TASKS]: "Tareas",
  [MODULES.DASHBOARD]: "Dashboard",
};

/**
 * Action display names (Spanish).
 */
export const ACTION_LABELS: Record<string, string> = {
  [ACTIONS.VIEW]: "Ver",
  [ACTIONS.CREATE]: "Crear",
  [ACTIONS.EDIT]: "Editar",
  [ACTIONS.DELETE]: "Eliminar",
  [ACTIONS.PUBLISH]: "Publicar",
  [ACTIONS.CONFIRM_COMPLETION]: "Confirmar finalización",
  [ACTIONS.BULK_SET_TYPE]: "Tipo masivo",
  [ACTIONS.DOWNLOAD_REPORTS]: "Descargar reportes",
  [ACTIONS.DELETE_PUBLISHED]: "Eliminar publicados",
  [ACTIONS.UNPUBLISH]: "Despublicar",
  [ACTIONS.BULK_ACTIONS]: "Acciones masivas",
  [ACTIONS.DOWNLOAD]: "Descargar",
  [ACTIONS.VIEW_AUDIT]: "Ver historial",
  [ACTIONS.MANAGE_CONTACTS]: "Gestionar contactos",
  [ACTIONS.MANAGE_ACCESS]: "Gestionar acceso",
  [ACTIONS.CHANGE_ROLE]: "Cambiar rol",
  [ACTIONS.RESET_PASSWORD]: "Restablecer contraseña",
  [ACTIONS.IMPORT]: "Importar",
  [ACTIONS.REORDER]: "Reordenar",
  [ACTIONS.MANAGE_COMMENTS]: "Gestionar comentarios",
  [ACTIONS.MANAGE_DEPENDENCIES]: "Gestionar dependencias",
  [ACTIONS.VIEW_STATS]: "Ver estadísticas",
};
