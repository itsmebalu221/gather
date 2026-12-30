'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { canvasThemes, campaignVibes } from '@/lib/canvas-themes';
import type { Campaign, defaultCampaign } from '@/lib/campaigns';

type Appearance = Campaign | typeof defaultCampaign;
const motionQuery = '(prefers-reduced-motion: reduce)';
const reducedSubscribe = (fn: () => void) => {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', fn);
  return () => media.removeEventListener('change', fn);
};
const CanvasContext = createContext({
  enabled: false,
  vibe: canvasThemes['live-concert'],
  motion: false,
  visible: true,
  heroVisible: true,
  setHeroVisible: (_visible: boolean) => {},
});

export const useLivingCanvas = () => useContext(CanvasContext);

export function LivingCanvasProvider({
  children,
  campaign,
  enabled,
}: {
  children: ReactNode;
  campaign: Appearance;
  enabled: boolean;
}) {
  const vibe = canvasThemes[campaignVibes[campaign.theme]];
  const reduced = useSyncExternalStore(
    reducedSubscribe,
    () => matchMedia(motionQuery).matches,
    () => false,
  );
  const [visible, setVisible] = useState(true);
  const [heroVisible, setHeroVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  const motion = enabled && !reduced && (!('id' in campaign) || campaign.animation);
  const style = {
    '--canvas-bg': vibe.canvas,
    '--canvas-paper': vibe.paper,
    '--canvas-ink': vibe.ink,
    '--canvas-muted': vibe.muted,
    '--canvas-accent': vibe.accent,
  } as CSSProperties;
  return (
    <CanvasContext.Provider value={{ enabled, vibe, motion, visible, heroVisible, setHeroVisible }}>
      {enabled ? (
        <div
          className="canvas-host living-canvas"
          data-vibe={vibe.id}
          data-motion={motion && visible && heroVisible ? 'playing' : 'paused'}
          data-still={!motion ? 'true' : 'false'}
          style={style}
        >
          {children}
        </div>
      ) : (
        children
      )}
    </CanvasContext.Provider>
  );
}
