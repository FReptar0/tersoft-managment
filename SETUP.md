# Local Development Setup Guide

This guide will help you set up the TERP Activity Log Management System on your local machine using Docker for the database.

## Prerequisites

- Node.js 18+ installed
- Docker and Docker Compose installed
- npm or yarn

## Step-by-Step Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Start PostgreSQL with Docker

The project includes a `docker-compose.yml` file that sets up PostgreSQL automatically.

```bash
docker-compose up -d
```

This will:
- Pull the PostgreSQL 16 Alpine image
- Create a container named `tersoft_postgres`
- Expose port 5432
- Create a database named `tersoft_management`
- Create a persistent volume for data storage

**Verify the database is running:**

```bash
docker-compose ps
```

You should see the `tersoft_postgres` container with status "Up".

**To stop the database:**

```bash
docker-compose down
```

**To stop and remove all data:**

```bash
docker-compose down -v
```

### 3. Environment Variables

The `.env` file is already configured to connect to the Docker database:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/tersoft_management?schema=public"
AUTH_SECRET="your-super-secret-key-change-this-in-production"
NEXTAUTH_URL="http://localhost:3000"
```

No changes needed for local development!

### 4. Run Database Migrations

Create the database tables using Prisma:

```bash
npx prisma migrate dev --name init
```

This will:
- Create all tables in the database
- Generate the Prisma Client
- Automatically run the seed script (if configured)

### 5. Seed the Database (Optional but Recommended)

If the migration didn't automatically seed the database, run:

```bash
npm run db:seed
```

This creates:
- **Admin User**
  - Email: `admin@tersoft.mx`
  - Password: `admin123`
  - Role: ADMIN

- **Consultant User**
  - Email: `fernando@tersoft.mx`
  - Password: `consultant123`
  - Role: CONSULTANT

- **Sample Client**: Capstone Gold (Company)
- **Sample Contact**: Jorge Morán
- **Sample Project**: Consultoría

### 6. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Authentication for Local Development

### Default Credentials

Use these credentials to log in:

**Administrator:**
- Email: `admin@tersoft.mx`
- Password: `admin123`

**Consultant:**
- Email: `fernando@tersoft.mx`
- Password: `consultant123`

### How Authentication Works

1. **NextAuth.js**: Handles authentication with JWT tokens
2. **Session Management**: Sessions are stored as JWT tokens (no database sessions)
3. **Password Hashing**: Uses bcryptjs with salt rounds of 10
4. **Roles**: Two roles available - ADMIN and CONSULTANT

### Creating New Users (For Local Testing)

You can create new users in two ways:

#### Option 1: Using Prisma Studio (Recommended)

```bash
npx prisma studio
```

This opens a GUI at [http://localhost:5555](http://localhost:5555) where you can:
1. Navigate to the `User` model
2. Click "Add record"
3. Fill in the details
4. **Important**: Hash the password first using bcryptjs

**To hash a password for Prisma Studio:**

Create a temporary Node.js script:

```javascript
// hash-password.js
const bcrypt = require('bcryptjs');
const password = 'your-password-here';
const hashed = bcrypt.hashSync(password, 10);
console.log(hashed);
```

Run:
```bash
node hash-password.js
```

Copy the output and use it as the password in Prisma Studio.

#### Option 2: Modify the Seed Script

Edit `prisma/seed.ts` to add your custom users, then run:

```bash
npm run db:seed
```

### Protected Routes (Coming Soon)

Once we implement the UI, you'll be able to:
- Protect routes based on authentication status
- Restrict certain features to ADMIN role only
- Access user information in components via `useSession()`

## Database Management

### View Database with Prisma Studio

```bash
npx prisma studio
```

Opens a GUI at [http://localhost:5555](http://localhost:5555) to browse and edit data.

### Connect with psql (CLI)

```bash
docker exec -it tersoft_postgres psql -U postgres -d tersoft_management
```

### Reset Database

If you need to start fresh:

```bash
# Drop all tables and recreate
npx prisma migrate reset

# This will:
# 1. Drop the database
# 2. Create a new database
# 3. Run all migrations
# 4. Run the seed script
```

### Create New Migration

After changing `prisma/schema.prisma`:

```bash
npx prisma migrate dev --name description_of_change
```

### Production migrations

Production migrations are applied automatically by `.github/workflows/deploy-prod.yml`
on every push to `main`. The workflow runs `prisma migrate deploy` against the
public schema, then against the demo schema, then triggers a Vercel deploy
via deploy hook.

Do not run `prisma migrate deploy` against the production database by hand.

See `docs/INTEGRITY-CHECKLIST.md` for the pre/post-merge gates every PR must
clear and the failure protocol for failed migrations.

### Manual / Partial Indexes

Prisma cannot express partial unique indexes (e.g. `WHERE "deletedAt" IS NULL`)
in `@@unique`. When uniqueness needs to ignore soft-deleted rows, write the
index as raw SQL inside a migration and leave a comment in `schema.prisma`
pointing to that migration. See
`prisma/migrations/20260505000000_partial_unique_active_monthly_reports` and
the comment on `model MonthlyReport` for the canonical example. If a future
`prisma migrate dev` proposes dropping such an index, edit the generated SQL
to preserve it.

## Troubleshooting

### Database Connection Failed

Check if Docker container is running:
```bash
docker-compose ps
```

If not running, start it:
```bash
docker-compose up -d
```

### Port 5432 Already in Use

If you have PostgreSQL installed locally, it might be using port 5432. Either:
1. Stop local PostgreSQL: `brew services stop postgresql` (Mac)
2. Change the port in `docker-compose.yml`:
   ```yaml
   ports:
     - "5433:5432"  # Use port 5433 instead
   ```
   Then update `DATABASE_URL` in `.env`:
   ```
   DATABASE_URL="postgresql://postgres:postgres@localhost:5433/tersoft_management?schema=public"
   ```

### Prisma Client Not Found

Regenerate the client:
```bash
npx prisma generate
```

### Authentication Not Working

1. Make sure `AUTH_SECRET` is set in `.env`
2. Verify the API route exists: `app/api/auth/[...nextauth]/route.ts`
3. Check that the user exists in the database
4. Verify password is correctly hashed

## Next Steps

After setup is complete:
1. Explore the database structure in Prisma Studio
2. Test authentication with the default credentials
3. Begin building the UI for Phase 2 (CRUD operations)

## Useful Commands Reference

```bash
# Docker
docker-compose up -d              # Start database
docker-compose down               # Stop database
docker-compose down -v            # Stop and remove data
docker-compose logs -f postgres   # View logs

# Database
npx prisma studio                 # Open database GUI
npx prisma migrate dev            # Create and apply migration
npx prisma migrate reset          # Reset database
npx prisma generate               # Generate Prisma Client
npm run db:seed                   # Seed database

# Development
npm run dev                       # Start dev server
npm run build                     # Build for production
npm run lint                      # Run linter
```
