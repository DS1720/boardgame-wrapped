import { useEffect, useState } from 'react';
import { indexOf, type BggIndex, type BggManifest } from '@/shared/bgg';

const RETRY_MS = 2000;
export const BGG_MANIFEST_UPDATED_EVENT = 'bgw:bgg-manifest-updated';

export const shouldPollForBggCredits = (index: BggIndex): boolean => index.size === 0;

/**
 * The BGG credit index, read from the render service.
 *
 * Unlike the box art manifest this is **not** a render-time asset: the five
 * credit modules consume it while `buildWrappedStats` runs in the browser, and
 * what reaches the renderer is the finished `WrappedStats`. So there is no
 * `delayRender` here and nothing in `src/video/` ever loads it.
 *
 * If the render service is not running yet when the page opens, this retries
 * periodically until the service responds so the credit slides enable
 * automatically without requiring a page reload.
 */
export const useBggIndex = (): BggIndex => {
  const [index, setIndex] = useState<BggIndex>(() => new Map());

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;

    const load = async (): Promise<boolean> => {
      try {
        const res = await fetch('/api/bgg/manifest');
        if (!res.ok) return false;
        const manifest = (await res.json()) as BggManifest;
        const nextIndex = indexOf(manifest);
        if (!cancelled) setIndex(nextIndex);
        return !shouldPollForBggCredits(nextIndex);
      } catch {
        return false;
      }
    };

    const startPolling = () => {
      if (timer !== null) return;
      timer = window.setInterval(() => {
        void load().then((ok) => {
          if (ok && timer !== null) {
            window.clearInterval(timer);
            timer = null;
          }
        });
      }, RETRY_MS);
    };

    void load().then((ok) => {
      if (!ok && !cancelled) startPolling();
    });

    const onUpdated = () => {
      void load();
    };
    window.addEventListener(BGG_MANIFEST_UPDATED_EVENT, onUpdated);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      window.removeEventListener(BGG_MANIFEST_UPDATED_EVENT, onUpdated);
    };
  }, []);

  return index;
};
