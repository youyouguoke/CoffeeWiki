import type { APIRoute } from 'astro';
import { recipes, learnGuides, entityTypes } from '../lib/data';

export const GET: APIRoute = () => {
  const docs: { title: string; type: string; desc: string; href: string; extra?: string }[] = [];
  docs.push(
    { title: 'Coffee Calculator', type: 'Tool', desc: 'Calculate coffee dose, water amount, and brewing ratio in three modes.', href: '/tools/coffee-calculator/', extra: 'ratio dose water cups calculator' },
    { title: 'Brew Timer', type: 'Tool', desc: 'Stage-based brewing timer with custom or recipe-driven stages.', href: '/tools/brew-timer/', extra: 'timer bloom pour stages' },
    { title: 'Coffee Cost Calculator', type: 'Tool', desc: 'Estimate the cost of each cup from bean price and dose.', href: '/tools/coffee-cost-calculator/', extra: 'cost price cup budget' },
  );
  for (const r of recipes) {
    docs.push({
      title: r.title,
      type: 'Recipe',
      desc: r.short_description,
      href: `/recipes/${r.method_path}/`,
      extra: `${r.brewing_method} ${r.author_credit} ${r.ratio}`,
    });
  }
  for (const t of entityTypes) {
    for (const e of t.data) {
      docs.push({
        title: e.name,
        type: 'Database',
        desc: e.description,
        href: `/coffee-database/${t.key}/${e.slug}/`,
        extra: `${t.type} ${e.aliases.join(' ')}`,
      });
    }
  }
  for (const g of learnGuides) {
    docs.push({ title: g.title, type: 'Learn', desc: g.summary, href: `/learn/${g.slug}/`, extra: g.category });
  }
  return new Response(JSON.stringify(docs), {
    headers: { 'Content-Type': 'application/json' },
  });
};
