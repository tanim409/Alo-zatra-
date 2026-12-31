# Alo Zatra (আলো যাত্রা)

A web app that connects out-of-school poor and street children with verified supporters, and keeps following them after admission.

**SEU CS Spark 2026, Preliminary Round | Domain B: SDG 10, Reduced Inequalities | UN Target 10.2**

- **Live App**: [https://alo-zatra.vercel.app](https://alo-zatra.vercel.app)
- **Live Docs**: [https://alo-zatra.vercel.app/docs](https://alo-zatra.vercel.app/docs)
- **Backend Health**: [https://alo-zatra.onrender.com/health](https://alo-zatra.onrender.com/health)
- **Full Documentation**: [DOCS.md](DOCS.md)

---

## Problem

- Poor and street children often remain out of school because their families cannot afford books, uniforms, fees, or daily essentials.
- Families do not know where to ask for trustworthy educational support.
- NGOs, government bodies, and individual supporters lack a single place to see which verified children actually need help.
- Without duplicate checks, the same child may receive support multiple times while other children receive nothing.
- Supporters cannot easily tell whether an application is genuine or track whether the child actually gets admitted and keeps attending school.

## Solution

Alo Zatra is a web platform that safely connects out-of-school children with verified supporters and tracks progress beyond admission:

1. **Apply**: A student/family or helper submits the child's situation and educational needs (no fixed amounts demanded from the family).
2. **Duplicate Prevention**: Birth registration numbers are checked nationwide using an HMAC hash (never stored in plain text) to block duplicate active cases. Children without a certificate receive a temporary ID.
3. **Admin Verification**: An admin reviews and verifies the application (removing any identifying details from the story) before supporters can take action.
4. **Support & Responsibility**: Verified supporters can pledge items/monthly food support or request full responsibility with a monthly and/or one-time offer for admin approval.
5. **Admission & Fee Proof**: Once approved, the supporter submits the school name, admission proof, and fee receipt; the admin reviews and approves each proof.
6. **Follow-up & Privacy**: Monthly attendance is tracked with a low-attendance alert below 75%. Every stage is transparent, while private details (name, full address, guardian phone, school and workplace names) remain hidden until admin approves responsibility. Every identity view is audit-logged.

---

## Technology

| Layer | Used |
| --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS v4, Vite |
| Backend | Python 3.12, FastAPI, SQLAlchemy, Alembic, Pydantic |
| Database and storage | PostgreSQL and Storage on Supabase (private bucket, signed URLs) |
| Auth | JWT, bcrypt, Google OAuth (`google-auth` server-side ID token verification; admin blocked) |
| Cache and rate limit | Redis (`INCR` + `EXPIRE`) with in-memory fallback (in-memory used on Render free tier) |
| Chatbot | LangGraph + Groq (`openai/gpt-oss-20b`) with role allow-lists, PII masking, and output checks |
| Deployment | Render (Docker backend), Vercel (frontend with SPA rewrite) |

Exact versions: `backend/requirements.txt` and `frontend/package.json`.

---

## Run Locally

Needs **Python 3.12+** (tested on `3.12.15`), **Node.js 20+** (tested on `22.23.4`), and a **Supabase** project.

1. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then fill in the values.
2. Apply the database schema:
   ```bash
   cd backend && .venv/bin/alembic upgrade head
   ```
3. *(Optional)* Seed synthetic demo data using your local SQL seed script (SQL files are excluded from the public repo via `.gitignore`).
4. **Backend**:
   ```bash
   cd backend
   python -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8001
   ```
5. **Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
6. Open `http://localhost:5173`.

### Run with Docker

```bash
docker compose --env-file frontend/.env up --build -d
```

---

## Verification & Tests

```bash
cd frontend && npm run check:i18n && npx tsc --noEmit && npm run build
```

*(Note: backend `pytest` suites under `backend/tests/` are excluded from the public repository via `.gitignore` and run locally against an isolated `test_shikkhasetu` schema.)*

---

## Demo Accounts (Synthetic)

Password for all demo accounts: `DemoPassword123!`

| Role | Email |
| --- | --- |
| Student / Family | `family.demo@shikkhasetu.org` |
| Supporter | `supporter.demo@shikkhasetu.org` |
| Admin | `admin.demo@shikkhasetu.org` |

One-click demo login buttons are also available on `/login`.

---

## Third-Party and AI Disclosure

| Tool | Used for |
| --- | --- |
| Open-source libraries (`requirements.txt`, `package.json`) | Framework, UI, ORM, migrations, validation, auth, tests |
| Supabase | PostgreSQL database and private file storage |
| Render & Vercel | Free-tier backend (Docker) and frontend hosting |
| Groq API & LangGraph | Role-aware helper chatbot inference and guardrail orchestration |
| Google Identity Services (`google-auth`) | Optional Google Sign-In / Sign-Up |
| Hind Siliguri (`@fontsource/hind-siliguri`) & Lucide React | Self-hosted Bangla/Latin typography and UI icons |
| Claude (Anthropic) | Idea discussion, requirements, build prompts, documentation draft |
| Antigravity | Code scaffolding, refactoring, UI, Docker setup, debugging, and docs |

**Done by the team**: Problem selection, feature decisions, Supabase/Google/Groq setup, manual testing across roles, bug reporting, and production deployment on Render and Vercel.

---

## Simulated Parts

- All people, children, phone numbers, and cases are 100% synthetic.
- Pledges record commitments only; no real money or payment gateway is integrated.
- Verification in demo accounts is simulated.
- Food delivery and attendance are entered by hand.

## Limitations

- **No separate School role/portal**: Schools do not log in directly. The approved responsible supporter submits the school name, admission proof, fee receipt, and monthly attendance records, and an admin reviews and approves each one.
- **No direct school-system integration**: School enrollment, fees, and attendance are manually entered and verified rather than synced with government or school databases.
- **No child photos (privacy protection)**: We intentionally did not add child photo uploads due to privacy and child-safety concerns.
- See [DOCS.md](DOCS.md) (also rendered publicly at `/docs`) for full technical details.
