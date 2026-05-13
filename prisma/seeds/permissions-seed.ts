/**
 * Permission system seed script.
 *
 * Creates:
 * 1. Five system roles matching current UserRole enum
 * 2. All 42 permission records
 * 3. RolePermission entries replicating current hardcoded behavior
 * 4. Updates existing users' roleId based on their current role enum
 *
 * Run with: npx tsx prisma/seeds/permissions-seed.ts
 */

import { PrismaClient, PermissionScope, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

// --- Role Definitions ---
const ROLES = [
  {
    name: "Super Admin",
    slug: "superadmin",
    description: "Acceso total al sistema",
    level: 100,
    isSystemRole: true,
    isClientRole: false,
    receivesWeeklySummary: true,
  },
  {
    name: "Admin",
    slug: "admin",
    description: "Administrador del sistema",
    level: 80,
    isSystemRole: true,
    isClientRole: false,
    receivesWeeklySummary: true,
  },
  {
    name: "Supervisor",
    slug: "supervisor",
    description: "Supervisor de consultores",
    level: 60,
    isSystemRole: true,
    isClientRole: false,
    receivesWeeklySummary: true,
  },
  {
    name: "Consultant",
    slug: "consultant",
    description: "Consultor",
    level: 40,
    isSystemRole: true,
    isClientRole: false,
    receivesWeeklySummary: false,
  },
  {
    name: "Client",
    slug: "client",
    description: "Usuario de portal de cliente",
    level: 10,
    isSystemRole: true,
    isClientRole: true,
    receivesWeeklySummary: false,
  },
];

// --- Permission Definitions ---
interface PermDef {
  module: string;
  action: string;
  description: string;
}

const PERMISSIONS: PermDef[] = [
  // Projects (8)
  { module: "projects", action: "view", description: "Ver proyectos" },
  { module: "projects", action: "create", description: "Crear proyectos" },
  { module: "projects", action: "edit", description: "Editar proyectos" },
  { module: "projects", action: "delete", description: "Eliminar proyectos" },
  { module: "projects", action: "publish", description: "Publicar proyectos" },
  { module: "projects", action: "confirm_completion", description: "Confirmar finalización de proyectos" },
  { module: "projects", action: "bulk_set_type", description: "Asignar tipos masivamente" },
  { module: "projects", action: "download_reports", description: "Descargar reportes de proyectos" },

  // Reports (10)
  { module: "reports", action: "view", description: "Ver reportes" },
  { module: "reports", action: "create", description: "Crear reportes" },
  { module: "reports", action: "edit", description: "Editar reportes" },
  { module: "reports", action: "delete", description: "Eliminar reportes" },
  { module: "reports", action: "delete_published", description: "Eliminar reportes publicados" },
  { module: "reports", action: "publish", description: "Publicar reportes" },
  { module: "reports", action: "unpublish", description: "Despublicar reportes" },
  { module: "reports", action: "bulk_actions", description: "Acciones masivas en reportes" },
  { module: "reports", action: "download", description: "Descargar reportes" },
  { module: "reports", action: "view_audit", description: "Ver historial de cambios de reportes" },

  // Activities (4)
  { module: "activities", action: "view", description: "Ver actividades" },
  { module: "activities", action: "create", description: "Crear actividades" },
  { module: "activities", action: "edit", description: "Editar actividades" },
  { module: "activities", action: "delete", description: "Eliminar actividades" },

  // Clients (6)
  { module: "clients", action: "view", description: "Ver clientes" },
  { module: "clients", action: "create", description: "Crear clientes" },
  { module: "clients", action: "edit", description: "Editar clientes" },
  { module: "clients", action: "delete", description: "Eliminar clientes" },
  { module: "clients", action: "manage_contacts", description: "Gestionar contactos" },
  { module: "clients", action: "manage_access", description: "Gestionar acceso de contactos" },

  // Users (6)
  { module: "users", action: "view", description: "Ver usuarios" },
  { module: "users", action: "create", description: "Crear usuarios" },
  { module: "users", action: "edit", description: "Editar usuarios" },
  { module: "users", action: "delete", description: "Eliminar usuarios" },
  { module: "users", action: "change_role", description: "Cambiar rol de usuarios" },
  { module: "users", action: "reset_password", description: "Restablecer contraseñas" },

  // Tasks (8)
  { module: "tasks", action: "view", description: "Ver tareas" },
  { module: "tasks", action: "create", description: "Crear tareas" },
  { module: "tasks", action: "edit", description: "Editar tareas" },
  { module: "tasks", action: "delete", description: "Eliminar tareas" },
  { module: "tasks", action: "import", description: "Importar tareas" },
  { module: "tasks", action: "reorder", description: "Reordenar tareas" },
  { module: "tasks", action: "manage_comments", description: "Gestionar comentarios" },
  { module: "tasks", action: "manage_dependencies", description: "Gestionar dependencias" },

  // Dashboard (2)
  { module: "dashboard", action: "view", description: "Ver dashboard" },
  { module: "dashboard", action: "view_stats", description: "Ver estadísticas" },
];

// --- Role -> Permission Matrix ---
// Maps role slug -> { "module:action": scope }
type ScopeMatrix = Record<string, PermissionScope>;

const ALL = PermissionScope.ALL;
const OWN = PermissionScope.OWN;
const NONE = PermissionScope.NONE;

const ROLE_PERMISSIONS: Record<string, ScopeMatrix> = {
  superadmin: {
    // ALL permissions with ALL scope
    ...Object.fromEntries(
      PERMISSIONS.map((p) => [`${p.module}:${p.action}`, ALL])
    ),
  },
  admin: {
    // Same as superadmin (level prevents managing higher-level users)
    ...Object.fromEntries(
      PERMISSIONS.map((p) => [`${p.module}:${p.action}`, ALL])
    ),
  },
  supervisor: {
    // Projects
    "projects:view": ALL,
    "projects:create": ALL,
    "projects:edit": ALL,
    "projects:delete": ALL,
    "projects:publish": ALL,
    "projects:confirm_completion": ALL,
    "projects:bulk_set_type": NONE,
    "projects:download_reports": ALL,

    // Reports
    "reports:view": ALL,
    "reports:create": ALL,
    "reports:edit": ALL,
    "reports:delete": ALL,
    "reports:delete_published": NONE, // Needs explicit permission (canDeletePublishedReports)
    "reports:publish": ALL,
    "reports:unpublish": ALL,
    "reports:bulk_actions": ALL,
    "reports:download": ALL,
    "reports:view_audit": ALL,

    // Activities
    "activities:view": ALL,
    "activities:create": ALL,
    "activities:edit": ALL,
    "activities:delete": ALL,

    // Clients
    "clients:view": ALL,
    "clients:create": ALL,
    "clients:edit": ALL,
    "clients:delete": ALL,
    "clients:manage_contacts": ALL,
    "clients:manage_access": ALL,

    // Users (limited)
    "users:view": ALL,
    "users:create": ALL,
    "users:edit": ALL,
    "users:delete": ALL,
    "users:change_role": NONE,
    "users:reset_password": ALL,

    // Tasks
    "tasks:view": ALL,
    "tasks:create": ALL,
    "tasks:edit": ALL,
    "tasks:delete": ALL,
    "tasks:import": ALL,
    "tasks:reorder": ALL,
    "tasks:manage_comments": ALL,
    "tasks:manage_dependencies": ALL,

    // Dashboard
    "dashboard:view": ALL,
    "dashboard:view_stats": ALL,
  },
  consultant: {
    // Projects (view only)
    "projects:view": ALL,
    "projects:create": NONE,
    "projects:edit": NONE,
    "projects:delete": NONE,
    "projects:publish": NONE,
    "projects:confirm_completion": ALL,
    "projects:bulk_set_type": NONE,
    "projects:download_reports": NONE,

    // Reports (own scope)
    "reports:view": OWN,
    "reports:create": OWN,
    "reports:edit": OWN,
    "reports:delete": OWN,
    "reports:delete_published": NONE,
    "reports:publish": OWN,
    "reports:unpublish": NONE,
    "reports:bulk_actions": OWN,
    "reports:download": OWN,
    "reports:view_audit": NONE,

    // Activities (own scope)
    "activities:view": OWN,
    "activities:create": OWN,
    "activities:edit": OWN,
    "activities:delete": OWN,

    // Clients (view only)
    "clients:view": ALL,
    "clients:create": NONE,
    "clients:edit": NONE,
    "clients:delete": NONE,
    "clients:manage_contacts": NONE,
    "clients:manage_access": NONE,

    // Users
    "users:view": NONE,
    "users:create": NONE,
    "users:edit": NONE,
    "users:delete": NONE,
    "users:change_role": NONE,
    "users:reset_password": NONE,

    // Tasks (view + edit assigned)
    "tasks:view": ALL,
    "tasks:create": NONE,
    "tasks:edit": OWN,
    "tasks:delete": NONE,
    "tasks:import": NONE,
    "tasks:reorder": NONE,
    "tasks:manage_comments": ALL,
    "tasks:manage_dependencies": NONE,

    // Dashboard
    "dashboard:view": ALL,
    "dashboard:view_stats": NONE,
  },
  client: {
    // Projects (own client only)
    "projects:view": OWN,
    "projects:create": NONE,
    "projects:edit": NONE,
    "projects:delete": NONE,
    "projects:publish": NONE,
    "projects:confirm_completion": NONE,
    "projects:bulk_set_type": NONE,
    "projects:download_reports": NONE,

    // Reports (own client only)
    "reports:view": OWN,
    "reports:create": NONE,
    "reports:edit": NONE,
    "reports:delete": NONE,
    "reports:delete_published": NONE,
    "reports:publish": NONE,
    "reports:unpublish": NONE,
    "reports:bulk_actions": NONE,
    "reports:download": OWN,
    "reports:view_audit": NONE,

    // Activities
    "activities:view": OWN,
    "activities:create": NONE,
    "activities:edit": NONE,
    "activities:delete": NONE,

    // Clients (own client contacts only)
    "clients:view": NONE,
    "clients:create": NONE,
    "clients:edit": NONE,
    "clients:delete": NONE,
    "clients:manage_contacts": OWN,
    "clients:manage_access": OWN,

    // Users
    "users:view": NONE,
    "users:create": NONE,
    "users:edit": NONE,
    "users:delete": NONE,
    "users:change_role": NONE,
    "users:reset_password": NONE,

    // Tasks (view own projects)
    "tasks:view": OWN,
    "tasks:create": NONE,
    "tasks:edit": NONE,
    "tasks:delete": NONE,
    "tasks:import": NONE,
    "tasks:reorder": NONE,
    "tasks:manage_comments": OWN,
    "tasks:manage_dependencies": NONE,

    // Dashboard (client dashboard)
    "dashboard:view": OWN,
    "dashboard:view_stats": OWN,
  },
};

// --- Enum-to-slug mapping ---
const ROLE_ENUM_TO_SLUG: Record<string, string> = {
  SUPERADMIN: "superadmin",
  ADMIN: "admin",
  SUPERVISOR: "supervisor",
  CONSULTANT: "consultant",
  CLIENT: "client",
};

async function main() {
  console.log("Starting permissions seed...");

  // 1. Create Roles (upsert to be idempotent)
  console.log("Creating roles...");
  const roleMap: Record<string, string> = {};
  for (const roleDef of ROLES) {
    const role = await prisma.role.upsert({
      where: { slug: roleDef.slug },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        level: roleDef.level,
        isSystemRole: roleDef.isSystemRole,
        isClientRole: roleDef.isClientRole,
        receivesWeeklySummary: roleDef.receivesWeeklySummary,
      },
      create: roleDef,
    });
    roleMap[role.slug] = role.id;
    console.log(`  Role: ${role.name} (level ${role.level}, weeklySummary: ${role.receivesWeeklySummary}) -> ${role.id}`);
  }

  // 2. Create Permissions (upsert to be idempotent)
  console.log("Creating permissions...");
  const permMap: Record<string, string> = {};
  for (const permDef of PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: {
        module_action: {
          module: permDef.module,
          action: permDef.action,
        },
      },
      update: { description: permDef.description },
      create: permDef,
    });
    permMap[`${perm.module}:${perm.action}`] = perm.id;
  }
  console.log(`  Created ${Object.keys(permMap).length} permissions`);

  // 3. Create RolePermissions
  console.log("Creating role-permission mappings...");
  let rpCount = 0;
  for (const [roleSlug, scopeMatrix] of Object.entries(ROLE_PERMISSIONS)) {
    const roleId = roleMap[roleSlug];
    if (!roleId) {
      console.error(`  Role not found: ${roleSlug}`);
      continue;
    }

    for (const [permKey, scope] of Object.entries(scopeMatrix)) {
      const permissionId = permMap[permKey];
      if (!permissionId) {
        console.error(`  Permission not found: ${permKey}`);
        continue;
      }

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId,
            permissionId,
          },
        },
        update: { scope },
        create: {
          roleId,
          permissionId,
          scope,
        },
      });
      rpCount++;
    }
  }
  console.log(`  Created ${rpCount} role-permission entries`);

  // 4. Update existing users' roleId based on their current role enum
  console.log("Updating existing users with roleId...");
  for (const [enumValue, slug] of Object.entries(ROLE_ENUM_TO_SLUG)) {
    const roleId = roleMap[slug];
    if (!roleId) continue;

    const result = await prisma.user.updateMany({
      where: {
        role: enumValue as UserRole,
        roleId: null, // Only update users that don't already have a roleId
      },
      data: { roleId },
    });

    if (result.count > 0) {
      console.log(`  Updated ${result.count} ${enumValue} users -> roleId: ${roleId}`);
    }
  }

  // 5. Handle users with canDeletePublishedReports=true
  // For supervisors with this flag, update their role to have the delete_published permission
  // We handle this by checking at runtime instead of creating a variant role
  const supervisorsWithDeletePerm = await prisma.user.findMany({
    where: {
      role: UserRole.SUPERVISOR,
      canDeletePublishedReports: true,
    },
    select: { id: true, name: true },
  });

  if (supervisorsWithDeletePerm.length > 0) {
    console.log(`  Found ${supervisorsWithDeletePerm.length} supervisors with canDeletePublishedReports:`);
    for (const u of supervisorsWithDeletePerm) {
      console.log(`    - ${u.name} (${u.id})`);
    }
    console.log("  Note: These will be handled by the reports:delete_published permission during migration");
  }

  console.log("Permissions seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
