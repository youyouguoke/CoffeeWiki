// Lightweight GA4 / GTM wrapper. Events push to window.dataLayer via gtag().
// GTM container GTM-MQZ9J44K is loaded in BaseLayout.astro.
export function trackEvent(name: string, params: Record<string, string | number | boolean> = {}) {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (typeof w.gtag === 'function') {
    w.gtag('event', name, params);
  }
}
