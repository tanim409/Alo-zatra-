import { useApp } from '../context/AppContext';

export function DocsPage() {
  const { t } = useApp();
  return (
    <div className="max-w-4xl mx-auto py-10 space-y-8 text-sm leading-relaxed">
      <div>
        <h1 className="text-3xl font-bold mb-2">{t.docsTitle}</h1>
        <p className="text-muted">{t.docsSubtitle}</p>
      </div>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">{t.docsOverviewTitle}</h2>
        <p>{t.docsOverviewDesc}</p>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">{t.docsDemoTitle}</h2>
        <p className="text-muted">{t.docsDemoDesc}</p>
      </section>

      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-2">
        <h2 className="text-lg font-bold">{t.docsSafetyTitle}</h2>
        <p className="text-muted">{t.docsSafetyDesc}</p>
      </section>
    </div>
  );
}
