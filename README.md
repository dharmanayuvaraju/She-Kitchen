# SheKitchen

Home-chef food ordering platform built with Next.js 14 App Router, Tailwind CSS, FastAPI (Python 3.11), and Supabase (Postgres, Auth, Storage, Realtime).

## Environment Variables
Copy `.env.example` to `.env` (backend) and `frontend/.env.local` (frontend):
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `CORS_ORIGINS`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`

## Database Migrations
Run the SQL files in `supabase/migrations/` in order (`001_schema.sql` through `009_security_and_atomic_orders.sql`), then seed with:
```bash
python supabase/seed/seed.py
```

## Local Development
```bash
# Backend
cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend && npm install && npm run dev
```
