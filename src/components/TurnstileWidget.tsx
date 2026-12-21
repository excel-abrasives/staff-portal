import { useEffect, useRef, useState } from "react";

interface TurnstileRenderOptions {
  sitekey: string;
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;
const SCRIPT_LOAD_TIMEOUT_MS = 10_000;

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    const succeed = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const fail = (script?: HTMLScriptElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      scriptPromise = null;
      script?.remove();
      reject(new Error("Failed to load verification"));
    };
    const timer = window.setTimeout(
      () => fail(document.querySelector<HTMLScriptElement>('script[data-turnstile="true"]')),
      SCRIPT_LOAD_TIMEOUT_MS,
    );
    const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile="true"]');
    if (existing) {
      if (window.turnstile) {
        succeed();
        return;
      }
      existing.addEventListener("load", succeed, { once: true });
      existing.addEventListener("error", () => fail(existing), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.turnstile = "true";
    script.onload = succeed;
    script.onerror = () => fail(script);
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface TurnstileWidgetProps {
  onToken: (token: string | undefined) => void;
  /** Bump to discard the current widget/token and render a fresh challenge. */
  resetKey?: number;
  className?: string;
}

export function TurnstileWidget({ onToken, resetKey = 0, className = "" }: TurnstileWidgetProps) {
  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey) {
      onTokenRef.current(undefined);
      return;
    }
    let cancelled = false;
    let widgetId: string | null = null;
    onTokenRef.current(undefined);

    loadTurnstileScript()
      .then(() => {
        if (cancelled) return;
        setError(null);
        const turnstile = window.turnstile;
        const container = containerRef.current;
        if (!turnstile || !container) {
          setError("Verification could not be loaded.");
          return;
        }
        container.innerHTML = "";
        widgetId = turnstile.render(container, {
          sitekey: siteKey,
          callback: (token) => {
            if (!cancelled) onTokenRef.current(token);
          },
          "expired-callback": () => {
            if (!cancelled) onTokenRef.current(undefined);
          },
          "error-callback": () => {
            if (!cancelled) onTokenRef.current(undefined);
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setError("Verification could not be loaded. Refresh the page and try again.");
        }
      });

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // The widget is already gone.
        }
      }
    };
  }, [siteKey, resetKey]);

  if (!siteKey) return null;

  return (
    <div className={className}>
      <div ref={containerRef} />
      {error ? (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
