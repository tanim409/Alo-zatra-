export function DocsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-8 text-sm leading-relaxed">
      <div>
        <h1 className="text-3xl font-bold mb-2">ShikkhaSetu Documentation</h1>
        <p className="text-[var(--muted)]">
          SEU CS Spark 2026 • Domain B (SDG 10, Target 10.2)
        </p>
      </div>

      <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <h2 className="text-lg font-bold">1. Overview</h2>
        <p>
          ShikkhaSetu bridges poor and street children to verified supporters, school admission, and continuous monthly attendance tracking.
          Every child’s identity is protected by strict API-enforced privacy tiers and logged in an audit trail.
        </p>
      </section>

      <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <h2 className="text-lg font-bold">2. Setup & Architecture</h2>
        <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
          <li>Backend: Python, FastAPI, SQLAlchemy, Alembic, PostgreSQL (Supabase), JWT auth, pytest.</li>
          <li>Frontend: React, TypeScript, Tailwind CSS, Vite, React Router.</li>
          <li>Row Level Security (RLS) is enabled on all Supabase tables with no public policies; all data is served through FastAPI.</li>
          <li>Uploaded photos go to a private Supabase Storage bucket and are accessed via short-lived signed URLs.</li>
        </ul>
      </section>

      <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <h2 className="text-lg font-bold">3. Demo Logins (Synthetic Data)</h2>
        <p className="text-[var(--muted)]">
          Use the one-click Demo buttons on the Login page. The frontend sends only the role name to{' '}
          <code>POST /auth/demo-login</code>; the backend looks up the synthetic{' '}
          <code>is_demo</code> account in PostgreSQL.
        </p>
        <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
          <li>Family / Helper: submits and follows own cases.</li>
          <li>Supporter: views verified cases, pledges items or food support, requests full responsibility.</li>
          <li>School: verifies cases, confirms admission and fee receipts, enters monthly attendance.</li>
          <li>Admin: verifies accounts and cases, approves responsibility and transfers, monitors unclaimed 7-day alerts and audit logs.</li>
        </ul>
      </section>

      <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <h2 className="text-lg font-bold">4. Simulated Parts & Limitations</h2>
        <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
          <li>Identity verification for demo accounts is simulated and clearly labelled.</li>
          <li>Item-wise and monthly food support pledges record commitments only; no real money or payment gateway is integrated.</li>
          <li>All seeded children, phone numbers, and school records are 100% synthetic.</li>
        </ul>
      </section>

      <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <h2 className="text-lg font-bold">5. Third-Party & AI Disclosure</h2>
        <p className="text-[var(--muted)]">
          Built with FastAPI, SQLAlchemy, Alembic, React, Tailwind CSS, Lucide Icons, and PostgreSQL/Storage hosted on Supabase.
          AI coding assistance was used to accelerate scaffolding, implementation, and test generation; all logic, privacy rules, and tests were verified directly against the running codebase.
        </p>
      </section>
    </div>
  );
}
