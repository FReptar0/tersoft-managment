# TERP Activity Log Management System

A comprehensive system for managing consulting activity logs and generating monthly PDF reports for TERP consultants.

## Features

- **Client Management**: Manage individual and company clients with contacts
- **Project Tracking**: Create and manage projects for each client
- **Monthly Reports**: Create monthly activity reports with draft and published states
- **Activity Logging**: Track consulting activities with time conversion (minutes to decimal hours)
- **PDF Generation**: Automatically generate formatted PDFs following the "CAP [Month] [Year]" naming convention
- **User Authentication**: Secure login system with role-based access (Admin/Consultant)
- **Consultancy Types**: Support for different service types (En sitio, En TERP, Remoto, Tel/Email)

## Tech Stack

- **Frontend**: Next.js 15, TypeScript, Tailwind CSS, Shadcn/ui
- **Backend**: Next.js API Routes
- **Database**: PostgreSQL with Prisma ORM
- **Authentication**: NextAuth.js v5
- **PDF Generation**: (To be implemented)
- **Deployment**: Vercel-ready

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm or yarn

## Getting Started

**For detailed local development setup with Docker, see [SETUP.md](./SETUP.md)**

### Quick Start (Production)

#### 1. Clone the repository

```bash
git clone <repository-url>
cd tersoft-managment
```

### 2. Install dependencies

```bash
npm install
```

### 3. Setup environment variables

Copy the `.env.example` file to `.env`:

```bash
cp .env.example .env
```

Update the following variables in `.env`:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/tersoft_management?schema=public"
AUTH_SECRET="your-super-secret-key-change-this-in-production"
NEXTAUTH_URL="http://localhost:3000"
```

### 4. Setup PostgreSQL database

Make sure PostgreSQL is running and create the database:

```bash
createdb tersoft_management
```

Or using psql:

```sql
CREATE DATABASE tersoft_management;
```

### 5. Run database migrations

```bash
npx prisma migrate dev --name init
```

This will:
- Create all database tables
- Generate the Prisma Client

### 6. (Optional) Seed the database

Create a seed script or manually add your first admin user:

```bash
npx prisma studio
```

Then create a user with role "ADMIN". Hash the password using bcryptjs before storing.

### 7. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Database Schema

### Models

- **User**: Consultants and administrators
- **Client**: Individual or company clients
- **ClientContact**: Contact persons for company clients (required for companies)
- **Project**: Projects associated with clients
- **MonthlyReport**: Monthly activity reports (unique per client per month)
- **Activity**: Individual activities within a monthly report

### Key Business Rules

1. **One report per client per month**: Database enforces uniqueness constraint
2. **Company clients must have at least one contact**: Validation at application level
3. **Draft → Published workflow**: One-way transition that triggers PDF generation
4. **Automatic hour calculation**: Sum of all activities in decimal format

## Project Structure

```
tersoft-managment/
├── app/                    # Next.js app directory
│   ├── api/               # API routes
│   │   └── auth/         # NextAuth.js routes
│   ├── globals.css       # Global styles
│   ├── layout.tsx        # Root layout
│   └── page.tsx          # Home page
├── components/            # React components
│   └── ui/               # Shadcn/ui components
├── lib/                   # Utility functions
│   ├── auth.ts           # NextAuth configuration
│   ├── prisma.ts         # Prisma client instance
│   └── utils.ts          # Helper functions
├── prisma/                # Database schema and migrations
│   └── schema.prisma     # Database schema
├── types/                 # TypeScript type definitions
│   └── next-auth.d.ts    # NextAuth type extensions
├── .env                   # Environment variables (not in git)
├── .env.example          # Example environment variables
└── README.md             # This file
```

## Development Roadmap

### Phase 1: Project Setup ✅
- [x] Initialize Next.js with TypeScript
- [x] Setup Tailwind CSS and Shadcn/ui
- [x] Configure PostgreSQL and Prisma
- [x] Create database schema
- [x] Setup authentication

### Phase 2: Core CRUD Operations (In Progress)
- [ ] Client management
- [ ] Client contacts management
- [ ] Project management
- [ ] User/Consultant management

### Phase 3: Monthly Reports
- [ ] Monthly report creation (manual)
- [ ] Draft state functionality
- [ ] Activity entry form
- [ ] Time-to-decimal conversion
- [ ] Report listing and filtering

### Phase 4: PDF Generation
- [ ] PDF template design
- [ ] PDF generation on publish
- [ ] File storage
- [ ] State transition handling

### Phase 5: Polish & Deploy
- [ ] Validation and error handling
- [ ] UI/UX improvements
- [ ] Testing
- [ ] Deploy to Vercel

### Phase 6: Automation (Optional)
- [ ] Cron job for monthly auto-creation
- [ ] Notification system

## Available Scripts

```bash
# Development
npm run dev          # Start development server
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run ESLint

# Docker (Local Development)
docker-compose up -d      # Start PostgreSQL database
docker-compose down       # Stop PostgreSQL database
docker-compose down -v    # Stop and remove database data
docker-compose logs -f    # View database logs

# Database
npx prisma studio         # Open Prisma Studio (database GUI)
npx prisma migrate dev    # Create and apply migrations
npx prisma generate       # Generate Prisma Client
npx prisma db push        # Push schema changes without migration
npx prisma migrate reset  # Reset database (drops all data)
npm run db:seed           # Seed database with initial data
```

## Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/db` |
| `AUTH_SECRET` | NextAuth secret key | Random string (use `openssl rand -base64 32`) |
| `NEXTAUTH_URL` | Application URL | `http://localhost:3000` |

## Contributing

1. Create a feature branch
2. Make your changes
3. Test thoroughly
4. Submit a pull request

## License

Private - TERP Internal Use Only

## Support

For questions or issues, contact the development team.

