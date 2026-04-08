# Demo Mode Guide

⚠️ **SECURITY NOTE:** This file contains placeholder values. Replace `YOUR_PASSWORD_HERE` and `YOUR_HOST_HERE` with actual credentials from your `.env` file. **Never commit real credentials to version control.**

This application supports both **Demo** and **Production** modes using the same database connection but different PostgreSQL schemas.

## How It Works

- **Production Mode**: Uses `schema=public` - real production data
- **Demo Mode**: Uses `schema=demo` - demo/test data with sample reports

Both schemas exist in the same PostgreSQL database on AWS RDS.

## Switching Between Modes

### Option 1: Manual Switch (Recommended for Development)

Edit your `.env` file and change the `DATABASE_URL`:

**For Demo Mode:**
```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD_HERE@YOUR_HOST_HERE:5432/postgres?sslmode=require&schema=demo"
DEMO_MODE="true"
```

**For Production Mode:**
```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD_HERE@YOUR_HOST_HERE:5432/postgres?sslmode=require&schema=public"
DEMO_MODE="false"
```

### Option 2: Environment Variable Override (For Production Deployment)

Set the `DATABASE_URL` environment variable at deployment time:

**Vercel/Netlify/AWS:**
```bash
# Demo instance
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD_HERE@YOUR_HOST_HERE:5432/postgres?sslmode=require&schema=demo"
DEMO_MODE="true"

# Production instance
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD_HERE@YOUR_HOST_HERE:5432/postgres?sslmode=require&schema=public"
DEMO_MODE="false"
```

## Current Setup

### Demo Schema
- **URL**: Same RDS instance, `schema=demo`
- **Data**: 48 sample reports (2023-2025), 3 users, 2 clients, 2 projects
- **Users**:
  - SUPERADMIN: admin@tersoft.mx / admin123
  - Supervisor: supervisor@tersoft.mx / supervisor123
  - Consultant: fernando@tersoft.mx / consultant123

### Production Schema
- **URL**: Same RDS instance, `schema=public`
- **Data**: Only super admin user (fernando.rodriguez@tersoft.mx)
- **User**: fernando.rodriguez@tersoft.mx / TheDark78 (must change on first login)

## Useful Commands

### Production Schema Commands

```bash
# Reset production data (WIPES ALL DATA and creates only super admin)
npm run prod:reset

# Seed production super admin only (without reset)
npm run prod:seed-only

# View current schema being used
npx prisma db execute --stdin <<< "SELECT current_schema();"
```

⚠️ **WARNING**: Always use `prod:reset` instead of plain `npx prisma migrate reset` on production schema to avoid accidentally seeding demo data.

### Demo Schema Commands

```bash
# Reset demo data (full demo dataset)
npm run demo:reset

# Seed demo data (without reset)
npm run demo:seed
```

## Benefits

✅ **Same URL**: Use the same production URL for demo
✅ **Isolated Data**: Demo and production data are completely separate
✅ **Easy Switching**: Just change one environment variable
✅ **Cost Effective**: No need for separate database instances
✅ **Safe Testing**: Can't accidentally modify production data in demo mode

## Deployment Strategy

### For Demo Instance (e.g., demo.tersoft.mx)
```env
DATABASE_URL="...schema=demo"
DEMO_MODE="true"
NEXTAUTH_URL="https://demo.tersoft.mx"
```

### For Production Instance (e.g., app.tersoft.mx)
```env
DATABASE_URL="...schema=public"
DEMO_MODE="false"
NEXTAUTH_URL="https://app.tersoft.mx"
```

Both can be deployed from the same codebase!

## Maintenance

### Reset Production Schema (⚠️ DESTRUCTIVE)

To wipe production data and create only the super admin:

```bash
# 1. Ensure .env is set to production
DATABASE_URL="...schema=public"
DEMO_MODE="false"

# 2. Reset production (WIPES ALL DATA)
npm run prod:reset
```

This command will:
- Delete all data in public schema
- Run migrations
- Create ONLY the super admin user (fernando.rodriguez@tersoft.mx / TheDark78)

⚠️ **CRITICAL WARNING**: This permanently deletes ALL production data. Always backup first!

### Refresh Demo Data

To reset demo data to the default state:

```bash
# 1. Ensure .env is set to demo mode
DATABASE_URL="...schema=demo"
DEMO_MODE="true"

# 2. Reset and reseed with demo data
npm run demo:reset
```

This creates 48 sample reports, 3 users, 2 clients, and 2 projects.

### Backup Production Data
```bash
# Export production schema only
pg_dump -h tersoft-managment.cnmntm0xxujx.us-east-2.rds.amazonaws.com \
  -U postgres -n public postgres > backup.sql
```

### Backup Demo Data
```bash
# Export demo schema only
pg_dump -h tersoft-managment.cnmntm0xxujx.us-east-2.rds.amazonaws.com \
  -U postgres -n demo postgres > demo-backup.sql
```

## Common Pitfalls

### ❌ DON'T: Run plain migrate reset without specifying scripts

```bash
# This will run the default seed and add demo data to whichever schema is active!
npx prisma migrate reset --force
```

### ✅ DO: Always use the named scripts

```bash
# For production
npm run prod:reset

# For demo
npm run demo:reset
```

### ❌ DON'T: Mix up the schema in .env with DEMO_MODE

Always ensure both match:

```env
# Production
DATABASE_URL="...schema=public"
DEMO_MODE="false"

# Demo
DATABASE_URL="...schema=demo"
DEMO_MODE="true"
```


```json
{
  "scripts": {
    "prod:reset": "cross-env DEMO_MODE=false npm run reset-and-seed",
    "demo:reset": "cross-env DEMO_MODE=true npm run reset-and-seed",
    "reset-and-seed": "npx prisma migrate reset --force && ts-node prisma/seed.ts"
  }
}
```