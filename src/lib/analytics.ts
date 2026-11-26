// Lightweight GA4 wrapper. No-ops until a measurement ID is configured.
// [待确认] GA4 measurement ID for coffeewiki.org — set PUBLIC_GA4_ID at build time.
export function trackEvent(name: string, params: Record<string, string | number | boolean> = {}) {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (typeof w.gtag === 'function') {
    w.gtag('event', name, params);
  }
}
