# Alo Zatra (আলো যাত্রা) — Documentation

**SEU CS Spark 2026 • Domain B • SDG 10 (Target 10.2)**

Alo Zatra connects out-of-school and street children to verified supporters, school admission, and continuous monthly attendance follow-up while strictly protecting child identity.

---

## 1. Architecture & Stack

- **Backend**: Python 3.12, FastAPI, SQLAlchemy, Alembic, Pydantic, PostgreSQL (Supabase), JWT auth, bcrypt, Redis rate limiting (in-memory fallback)
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite, React Router
- **Database & Storage**: Supabase PostgreSQL (RLS enabled on every table; all data served through FastAPI) + private Supabase Storage bucket for proof documents with short-lived signed URLs
- **Real-time Notifications**: Transactional outbox / same-transaction inserts + FastAPI SSE stream with 10-second polling fallback
- **Deployment**: Docker & Docker Compose (`redis`, `backend`, `frontend` via nginx with SPA fallback)

---

## 2. Role Permissions & Privacy Tiers

- **Student / Family (`family`)**: Can apply for a child, report a child, and view only their own applications and notifications. Cannot browse other families' cases.
- **Supporter (`supporter`)**:
  - **Verified tab**: Verified unclaimed cases (can pledge items/food and request responsibility with monthly and/or one-time offer).
  - **Unverified tab**: View-only preview with phone/ID numbers masked in story; pledge and responsibility actions are disabled and rejected (`403`) in the API.
  - **Track tab**: Only their own admin-approved children (step-specific admission proof, fee receipt, monthly attendance, and food delivery status).
  - **My requests tab**: Latest status per case, clickable to open the case.
- **Admin (`admin`)**: Verifies/rejects cases (with required reason), approves/proposes/rejects responsibility offers, approves proofs and attendance, replies to supporter messages, handles reports/transfers, and reviews audit logs.
- **Identity protection**: Name, full address, guardian phone, school name, and workplace name stay hidden until admin approves responsibility. Every identity view is recorded in `identity_audit_logs`.

---

## 3. Authentication & Rate Limits

- **Email / Password**: bcrypt hashes, JWT with expiry, protected routes, Bangla error messages, session persisted in `localStorage`.
- **Google OAuth**: Google Identity Services ID token verified server-side with `google-auth` (signature, audience, issuer, expiry, `email_verified`). New users select `family` or `supporter`; existing password accounts must verify password once before linking; `admin` accounts can never be created or linked via Google.
- **Demo Logins**: One-click buttons on `/login` (`family`, `supporter`, `admin`) using synthetic `is_demo` accounts.
- **Rate Limits** (Redis `INCR` + `EXPIRE` with in-memory fallback; `429` + `Retry-After` + Bangla message):
  - Login: 5 failed tries per email+IP / 15 min
  - Register: 3 per IP / hour
  - Google: 10 per IP / min
  - Demo login: 30 per IP / min
  - Child report: 5 per user / hour
  - Chat: 10 per user / min

---

## 4. Agentic Chatbot (LangGraph + Groq)

- **Orchestration & Model**: LangGraph state graph inside FastAPI using Groq (`openai/gpt-oss-20b`). API key stays strictly on the backend.
- **Privacy**: Phone numbers and long ID numbers are masked before reaching the LLM. Child names, addresses, guardian phones, and birth registration numbers are never sent.
- **Guardrails**:
  1. Input validation (login required, 500-char max, 10 msg/min rate limit, off-topic/rule-change refusal, PII masking).
  2. Server-side role tool allow-list, Pydantic schemas, ownership checks, max 5 tool calls, 20s timeout.
  3. Write confirmation card (expires in 5 minutes) required before executing writes.
  4. Output scanning to strip internal tool names, phone numbers, long IDs, and API keys.

---

## 5. Docker Setup

```bash
# Build and run redis, backend (port 8001), and frontend (port 5173)
docker compose --env-file frontend/.env up --build -d
```

- `frontend/nginx.conf` serves the built SPA with `try_files $uri $uri/ /index.html;`, so direct page reloads on `/docs`, `/login`, `/dashboard`, and `/cases/:code` all work cleanly.

---

## 6. AI & Third-Party Disclosure Table

| Tool / Service | Category | Purpose in Alo Zatra | Data Shared / Privacy Notes |
| --- | --- | --- | --- |
| Supabase (PostgreSQL + Storage) | Infrastructure / Database | Primary database, migrations, private proof storage | Synthetic demo data only; RLS enabled; signed URLs |
| Groq API (`openai/gpt-oss-20b`) | AI / LLM Inference | Powers the in-app role-aware helper chatbot | Masked text and non-identifying fields only; no PII/keys |
| LangGraph | AI Orchestration | Stateful tool routing and guardrail enforcement for chatbot | Runs inside FastAPI backend |
| Google Identity Services (`google-auth`) | Authentication / OAuth | Optional Google Sign-In / Sign-Up | Standard OAuth ID token verified server-side; admin blocked |
| Redis | Infrastructure / Cache | Rate-limiting counters (`INCR` + `EXPIRE`) | Ephemeral IP/user counters only; in-memory fallback |
| FastAPI / SQLAlchemy / Alembic / Pydantic | Backend Framework | REST API, ORM, schema migrations, validation | Open-source libraries |
| React / TypeScript / Tailwind CSS / Vite | Frontend Framework | Responsive, bilingual (`bn`/`en`), accessible UI | Open-source libraries |
| Lucide React | UI Icons | Accessible iconography | Open-source library |
| Hind Siliguri (`@fontsource/hind-siliguri`) | Typography | Self-hosted Bangla & Latin webfont | Self-hosted (no external font tracking) |
| AI Coding Assistant | Development Tool | Assisted with scaffolding, refactoring, UI, and documentation | All logic, privacy rules, and tests verified in codebase |

---

## 7. Simulated Parts & Limitations

- **No separate School role/portal**: Schools do not have their own accounts. The approved responsible supporter submits school name, admission proof, fee receipt, and monthly attendance with proof files, and an admin reviews/approves each record.
- **No child photo upload (privacy protection)**: We intentionally did not add child photo uploads due to privacy and child-safety concerns.
- Demo account verification is simulated and clearly labelled.
- Item-wise and monthly food support pledges record commitments only; no real money or payment gateway is integrated.
- All seeded children, phone numbers, and school records are 100% synthetic.
- The AI helper can make mistakes; admin approvals/rejections and sensitive forms always happen on dedicated app pages.
