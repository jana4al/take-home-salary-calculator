/**
 * Thin wrapper around Google Analytics (gtag is loaded in index.html).
 * Only send non-identifying choices here (state, city, filing status). Never send pay amounts.
 */
type EventParams = Record<string, string | number | boolean>;

declare global {
  interface Window {
    gtag?: (command: "event", name: string, params?: EventParams) => void;
  }
}

export function track(name: string, params: EventParams = {}): void {
  try {
    window.gtag?.("event", name, params);
  } catch {
    // Analytics must never break the calculator.
  }
}
