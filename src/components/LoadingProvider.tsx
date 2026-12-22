"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

const DELAY_MS = 1000;

function RouteChangeWatcher({ onRouteSettled }: { onRouteSettled: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const key = `${pathname}?${searchParams?.toString() ?? ""}`;
  const prevKey = useRef(key);

  useEffect(() => {
    if (prevKey.current !== key) {
      prevKey.current = key;
      onRouteSettled();
    }
  }, [key, onRouteSettled]);

  return null;
}

export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const activeCountRef = useRef(0);
  const navPendingRef = useRef(false);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncLoadingState = useCallback(() => {
    const isBusy = activeCountRef.current > 0 || navPendingRef.current;
    if (isBusy) {
      if (!delayTimerRef.current) {
        delayTimerRef.current = setTimeout(() => {
          if (activeCountRef.current > 0 || navPendingRef.current) {
            setVisible(true);
          }
        }, DELAY_MS);
      }
    } else {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      setVisible(false);
    }
  }, []);

  const settleNavigation = useCallback(() => {
    navPendingRef.current = false;
    syncLoadingState();
  }, [syncLoadingState]);

  useEffect(() => {
    const sync = syncLoadingState;

    // 1. Intercept GET fetch calls (excluding silent background polls)
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (
        init?.method ||
        (input instanceof Request ? input.method : "GET")
      ).toUpperCase();

      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined)
      );
      const isSilentPoll = headers.get("x-silent-poll") === "1";

      if (method !== "GET" || isSilentPoll) {
        return originalFetch(input, init);
      }

      activeCountRef.current += 1;
      sync();
      try {
        return await originalFetch(input, init);
      } finally {
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        sync();
      }
    };

    // 2. Intercept internal <Link> clicks for navigation loading
    const handleClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (
        !href ||
        !href.startsWith("/") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      const current = `${window.location.pathname}${window.location.search}`;
      if (href === current) return;

      navPendingRef.current = true;
      sync();

      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = setTimeout(() => {
        navPendingRef.current = false;
        sync();
      }, 15000);
    };

    document.addEventListener("click", handleClick, true);

    return () => {
      window.fetch = originalFetch;
      document.removeEventListener("click", handleClick, true);
      if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    };
  }, [syncLoadingState]);

  return (
    <>
      <Suspense fallback={null}>
        <RouteChangeWatcher onRouteSettled={settleNavigation} />
      </Suspense>

      {visible && (
        <div
          aria-live="polite"
          role="status"
          className="fixed inset-0 z-[100] bg-brand-navy/20 backdrop-blur-[2px] flex items-center justify-center"
        >
          <div className="fixed inset-x-0 top-0 h-0.5 bg-surface-container overflow-hidden">
            <div className="h-full w-1/2 bg-secondary animate-[pulse_1s_ease-in-out_infinite] rounded-full" />
          </div>
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-surface-white border border-border-subtle shadow-xl text-[13px] font-medium text-on-surface">
            <Loader2 className="w-4 h-4 animate-spin text-secondary" />
            <span>Loading...</span>
          </div>
        </div>
      )}

      {children}
    </>
  );
}
