'use client';
import { useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useCampaign } from './state';
import { useLivingCanvas } from './living-context';
import '@fontsource/dm-serif-display/latin-400-italic.css';

export function InteractiveHero() {
  const c = useLivingCanvas(),
    { campaign } = useCampaign(),
    ref = useRef<HTMLElement>(null),
    setVisible = c.setHeroVisible;
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.08,
    });
    if (ref.current) observer.observe(ref.current);
    return () => {
      observer.disconnect();
      setVisible(false);
    };
  }, [setVisible]);
  const theme = c.vibe;
  const title = 'id' in campaign ? campaign.title : theme.title;
  const concert = theme.id === 'live-concert' && !('id' in campaign);
  const [opener, secondLine] = title.split('\n');
  const [accent, ...ending] = secondLine?.split(' ') ?? [];
  const eyebrow = 'id' in campaign ? campaign.name : theme.eyebrow;
  const artStyle = {
    '--scene-aspect': theme.width / theme.height,
    '--scene-mobile-aspect': theme.mobileWidth / theme.mobileHeight,
  } as CSSProperties;
  return (
    <section className={`living-hero mood-${theme.id}`} ref={ref} aria-label="Discover experiences">
      <div className="living-hero-copy">
        {eyebrow && <span className="canvas-eyebrow">{eyebrow}</span>}
        <h1>
          {concert && accent ? (
            <>
              {opener}{' '}
              <span className="concert-phrase">
                <em>{accent}</em> {ending.join(' ')}
              </span>
            </>
          ) : (
            title
          )}
        </h1>
        <p>{'id' in campaign ? campaign.description : theme.description}</p>
        <Link href={campaign.ctaHref} className="campaign-discover-link">
          {'id' in campaign ? campaign.ctaLabel : 'Explore events'}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="living-hero-art" style={artStyle}>
        <div className="scene-painting">
          <picture>
            <source media="(max-width:700px)" srcSet={theme.mobile} />
            <img
              src={theme.hero}
              width={theme.width}
              height={theme.height}
              alt=""
              fetchPriority="high"
              loading="eager"
              decoding="async"
            />
          </picture>
        </div>
      </div>
    </section>
  );
}
export function AnimatedSearchPlaceholder({ paused }: { paused: boolean }) {
  const c = useLivingCanvas(),
    index = useRef(0),
    text = useRef<HTMLSpanElement>(null),
    animation = useRef<Animation | null>(null);
  useEffect(() => {
    index.current = 0;
    if (text.current) text.current.textContent = c.vibe.suggestions[0];
    if (paused || !c.enabled || !c.motion || !c.visible || !c.heroVisible) return;
    const timer = setInterval(() => {
      index.current = (index.current + 1) % c.vibe.suggestions.length;
      if (text.current) {
        text.current.textContent = c.vibe.suggestions[index.current];
        animation.current?.cancel();
        animation.current = text.current.animate(
          [
            { opacity: 0, transform: 'translateY(7px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 260, easing: 'ease-out' },
        );
      }
    }, 3800);
    return () => {
      clearInterval(timer);
      animation.current?.cancel();
    };
  }, [paused, c.enabled, c.motion, c.visible, c.heroVisible, c.vibe]);
  return (
    <span className="animated-search-placeholder" aria-hidden="true" hidden={paused}>
      <span ref={text}>{c.vibe.suggestions[0]}</span>
    </span>
  );
}
