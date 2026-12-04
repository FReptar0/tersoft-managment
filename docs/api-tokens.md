# Tokens de API

Un token de API permite que un bot (p. ej. el reporter) llame a la API sin sesión de navegador, actuando como el usuario que lo creó y con exactamente sus permisos y alcances (OWN/ALL). Para crearlo, entra con ese usuario a **Mi Perfil → Tokens de API**, ponle un nombre y un vencimiento (30 días, 90 días, 1 año o sin vencimiento) y copia el token en ese momento: empieza por `terp_` y no se vuelve a mostrar, porque sólo se guarda su sha256. Desde la misma sección se ve el prefijo, el último uso y se revoca; un token revocado o vencido responde `401` de inmediato. Crear, listar y revocar tokens exige sesión de navegador: un token no puede gestionar tokens. Si el dueño se da de baja (o, en usuarios cliente, se le revoca el acceso), sus tokens dejan de funcionar.

```bash
TOKEN="terp_..."   # guárdalo en un gestor de secretos, nunca en el repo
BASE="https://app.tersoft.mx"

# IDs: clientes, proyectos y tareas de un proyecto
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/clients"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/projects"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/projects/<projectId>/tasks"

# Reporte mensual (201; 409 si ya existe uno para ese cliente/proyecto/mes)
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"clientId":"<clientId>","projectId":"<projectId>","month":12,"year":2026,"supportTypes":["REMOTO"]}' \
  "$BASE/api/reports"

# Actividad dentro del reporte
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"monthlyReportId":"<reportId>","day":4,"description":"Revisión de procesos","contactName":"Jorge","hours":2}' \
  "$BASE/api/activities"
```

Rutas que aceptan token: todas las que pasan por `requirePermission` / `requireAuth` (`lib/permissions/check.ts`), entre ellas `GET/POST /api/reports`, `GET /api/reports/[id]`, `POST /api/activities`, `PUT/DELETE /api/activities/[id]`, `GET /api/clients`, `GET /api/projects` y `GET /api/projects/[id]/tasks`. Las rutas de `app/api/cron/*` siguen usando su `CRON_SECRET` y no aceptan tokens personales. Implementación: `lib/api-tokens.ts`.
