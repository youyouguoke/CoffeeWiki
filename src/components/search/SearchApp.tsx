import { useEffect, useMemo, useState } from 'react';
import { trackEvent } from '../../lib/analytics';

interface Doc {
  title: string;
  type: string;
  desc: string;
  href: string;
  extra?: string;
}

const TYPE_ORDER = ['Tool', 'Recipe', 'Database', 'Learn'];

export default function SearchApp() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [q, setQ] = useState('');
  const [submitted, setSubmitted] = useState('');

  useEffect(() => {
    fetch('/search-index.json')
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => setDocs([]));
  }, []);

  const results = useMemo(() => {
    if (!docs) return [];
    const needle = submitted.trim().toLowerCase();
    if (!needle) return [];
    const terms = needle.split(/\s+/);
    return docs
      .map((d) => {
        const hay = `${d.title} ${d.desc} ${d.extra ?? ''}`.toLowerCase();
        const score = terms.reduce((acc, t) => {
          if (d.title.toLowerCase().includes(t)) return acc + 3;
          if (hay.includes(t)) return acc + 1;
          return acc - 100; // all terms must match somewhere
        }, 0);
        return { d, score };
      })
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.d)
      .slice(0, 40);
  }, [docs, submitted]);

  const grouped = useMemo(() => {
    const m = new Map<string, Doc[]>();
    for (const d of results) {
      if (!m.has(d.type)) m.set(d.type, []);
      m.get(d.type)!.push(d);
    }
    return TYPE_ORDER.filter((t) => m.has(t)).map((t) => ({ type: t, items: m.get(t)! }));
  }, [results]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitted(q);
    if (q.trim()) trackEvent('database_search', { query_length: q.trim().length });
  };

  return (
    <div>
      <form onSubmit={submit} role="search" className="flex gap-2 mb-space-lg">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[20px] text-text-muted pointer-events-none">search</span>
          <label htmlFor="site-search" className="sr-only">Search CoffeeWiki</label>
          <input
            id="site-search"
            type="search"
            value={q}
            onChange={(e) => { setQ(e.target.value); if (e.target.value === '') setSubmitted(''); }}
            placeholder="Search tools, recipes, database entries, guides…"
            className="input-field !pl-12 !h-[52px] !rounded-[10px]"
            autoFocus
          />
        </div>
        <button type="submit" className="btn-primary">Search</button>
      </form>

      {docs === null && (
        <p className="font-body-md text-body-md text-text-muted">Loading search index…</p>
      )}

      {docs !== null && submitted.trim() === '' && (
        <div className="card p-space-xl text-center">
          <span className="material-symbols-outlined text-[40px] text-crema mb-space-sm">search</span>
          <p className="font-body-md text-body-md text-text-secondary">Type to search across tools, recipes, the coffee database, and learn guides.</p>
        </div>
      )}

      {docs !== null && submitted.trim() !== '' && results.length === 0 && (
        <div className="card p-space-xl text-center">
          <span className="material-symbols-outlined text-[40px] text-crema mb-space-sm">search_off</span>
          <p className="font-headline-sm text-headline-sm text-roasted-bean mb-1">No results for “{submitted}”</p>
          <p className="font-body-md text-body-md text-text-secondary">Try a broader term — for example a brewing method, an origin, or “ratio”.</p>
          <button onClick={() => { setQ(''); setSubmitted(''); }} className="btn-secondary mt-space-md">Clear search</button>
        </div>
      )}

      {grouped.map((g) => (
        <section key={g.type} className="mb-space-xl" aria-label={`${g.type} results`}>
          <h2 className="font-label-caps text-label-caps uppercase tracking-wider text-text-muted mb-space-sm">{g.type}s</h2>
          <div className="space-y-space-sm">
            {g.items.map((d) => (
              <a key={d.href} href={d.href} className="card p-space-md flex items-start gap-space-md hover:shadow-card-hover transition-all group block">
                <span className={`chip shrink-0 mt-0.5 ${g.type === 'Tool' ? '!bg-crema/40' : ''}`}>{d.type}</span>
                <span className="flex-1">
                  <span className="font-headline-sm text-headline-sm text-primary-container group-hover:text-on-tertiary-container transition-colors block">{d.title}</span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant block mt-0.5 line-clamp-2">{d.desc}</span>
                </span>
                <span className="material-symbols-outlined text-[18px] text-text-muted group-hover:text-primary-container group-hover:translate-x-0.5 transition-all shrink-0 mt-1">arrow_forward</span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
