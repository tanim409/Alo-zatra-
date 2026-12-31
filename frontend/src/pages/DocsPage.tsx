export function DocsPage() {
  return (
    <div className="max-w-4xl mx-auto py-10 space-y-8 text-sm leading-relaxed">
      <div>
        <h1 className="text-3xl font-bold mb-2">ShikkhaSetu Documentation</h1>
        <p className="text-muted">SEU CS Spark 2026 • Domain B (SDG 10, Target 10.2)</p>
      </div>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">1. Overview</h2>
        <p>
          ShikkhaSetu bridges poor and street children to verified supporters, school admission, and continuous monthly attendance tracking while strictly protecting child identity.
        </p>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">2. Setup & Architecture</h2>
        <ul className="list-disc list-inside space-y-1 text-muted">
          <li>Backend: Python, FastAPI, SQLAlchemy, Alembic, Pydantic, PostgreSQL (Supabase), JWT auth, pytest.</li>
          <li>Frontend: React, TypeScript, Tailwind CSS, Vite, React Router.</li>
          <li>Row Level Security (RLS) is enabled on all Supabase tables with no public policies; all data is served through FastAPI.</li>
          <li>Uploaded photos go to a private Supabase Storage bucket and are accessed via short-lived signed URLs.</li>
        </ul>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">3. Demo Logins (Synthetic Data)</h2>
        <p className="text-muted">
          Use the one-click Demo buttons on the Login page. The frontend sends only the role name to{' '}
          <code>POST /auth/demo-login</code>; the backend looks up the synthetic{' '}
          <code>is_demo</code> account in PostgreSQL.
        </p>
        <ul className="list-disc list-inside space-y-1 text-muted">
          <li>Family / Helper: submits and follows own cases.</li>
          <li>Supporter: views verified cases, pledges items or food support, requests full responsibility, and once approved submits school admission proof, fee receipt, and monthly attendance with proof files.</li>
          <li>Admin: verifies accounts and cases, approves responsibility, admission/fee proofs, attendance, and transfers, and monitors unclaimed 7-day alerts and audit logs.</li>
        </ul>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">4. Simulated Parts & Limitations</h2>
        <ul className="list-disc list-inside space-y-1 text-muted">
          <li>Identity verification for demo accounts is simulated and clearly labelled.</li>
          <li>Item-wise and monthly food support pledges record commitments only; no real money or payment gateway is integrated.</li>
          <li>All seeded children, phone numbers, and school records are 100% synthetic.</li>
        </ul>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">5. Agentic Chatbot (LangGraph + Groq)</h2>
        <ul className="list-disc list-inside space-y-1 text-muted">
          <li><strong>Provider & Model:</strong> Groq (<code>llama-3.3-70b-versatile</code>) orchestrated via LangGraph inside FastAPI. The API key stays on the backend only.</li>
          <li><strong>Data sent to LLM:</strong> Masked user messages (phone numbers and 10+ digit IDs stripped) and allow-listed, non-identifying tool results (never child names, photos, addresses, phones, or birth numbers).</li>
          <li><strong>Role Tools:</strong> Common (<code>explain_process</code>); Family (<code>list_my_applications</code>, <code>get_my_application_status</code>, <code>get_required_documents</code>, <code>start_application</code>); Supporter (<code>search_verified_cases</code>, <code>get_case_needs</code>, <code>list_my_requests</code>, <code>list_my_children</code>, <code>pledge_item</code>, <code>request_responsibility</code>); Admin read-only (<code>get_pending_counts</code>, <code>list_pending_cases</code>, <code>get_case_summary</code>, <code>list_pending_requests</code>, <code>list_low_attendance</code>).</li>
          <li><strong>Four Guardrails:</strong> (1) Input length (500 chars), rate limit (10/min), off-topic/rule-change/other-user refusal, PII masking; (2) Role tool allow-list, Pydantic validation, ownership checks, max 5 tool calls, 20s timeout; (3) Explicit Confirm/Cancel card required within 5 minutes for writes (<code>pledge_item</code>); (4) Output PII/key scanning with safe fallback.</li>
          <li><strong>Limitations:</strong> AI can make mistakes; admin verification/approvals and private forms are never executed directly in chat.</li>
        </ul>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">6. Third-Party & AI Disclosure</h2>
        <p className="text-muted">
          Built with FastAPI, SQLAlchemy, Alembic, React, Tailwind CSS, Lucide Icons, and PostgreSQL/Storage hosted on Supabase.
          AI coding assistance was used during development; all logic, privacy rules, and tests were verified directly against the codebase.
        </p>
      </section>
    </div>
  );
}
