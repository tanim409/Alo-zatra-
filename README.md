# ShikkhaSetu (শিক্ষাসেতু)

**SEU CS Spark 2026 — Domain B (SDG 10, Target 10.2)**

ShikkhaSetu connects out-of-school and street children to verified supporters, school admission, and continuous monthly attendance tracking while strictly protecting child identity.

---

## Architecture & Stack
- **Backend**: Python, FastAPI, SQLAlchemy, Alembic, Pydantic, PostgreSQL (Supabase), JWT auth, `pytest`
- **Frontend**: React, TypeScript, Tailwind CSS, Vite, React Router
- **Database & Storage**: Supabase PostgreSQL with Row Level Security (RLS) enabled on every table (no public policies; all data served through FastAPI) and a private Supabase Storage bucket for child photos.

## Setup

### 1. Backend
```bash
cd backend
cp .env.example .env   # Fill in SUPABASE_URL, SUPABASE_SECRET_KEY, DATABASE_URL, JWT_SECRET, BIRTH_HMAC_KEY
uv venv .venv
uv pip install -r requirements.txt
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload
```

### 2. Seed Synthetic Demo Data (run once)
Run `supabase/seed.sql` against your Supabase PostgreSQL database. All seeded children, phone numbers, and school records are 100% synthetic.

### 3. Frontend
```bash
cd frontend
cp .env.example .env   # Fill in VITE_API_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev
```

## Demo Logins
Use the one-click demo login buttons on `/login` (`family`, `supporter`, `admin`). The frontend sends only the selected role to `POST /auth/demo-login`, and the backend looks up the synthetic `is_demo` account in PostgreSQL.

## Privacy & Security Rules
- **Public / unverified supporter**: case code, age, class, district, needs.
- **Verified supporter before approval**: above + upazila, barrier, story, timeline.
- **Approved responsible supporter / submitter / admin**: name, signed photo URL, address, guardian phone; the approved responsible supporter also submits school name, admission proof, fee receipt, and monthly attendance with proof files (reviewed and approved by admin).
- Every identity view is recorded in `identity_audit_logs`.
- Birth registration numbers are stored only as an HMAC + last 4 digits, with a database-level unique constraint on active cases.

## Testing & Verification
- **Backend (`pytest` in isolated `test_shikkhasetu` schema)**:
  ```bash
  cd backend && .venv/bin/pytest -v
  ```
- **Frontend typecheck & build**:
  ```bash
  cd frontend && npm run build
  ```

## Simulated Parts, Limitations & Third-Party/AI Disclosure
- Verification for demo accounts is simulated and labelled.
- Item-wise and monthly food support pledges record commitments only; no real money or payment gateway is integrated.
- Built with FastAPI, SQLAlchemy, Alembic, React, Tailwind CSS, Lucide Icons, and Supabase. AI coding assistance was used during development; all business rules, privacy tiers, and tests were verified directly against the codebase.
