import { memo } from 'react';
export const artworkAssets = {
  music: '/assets/artwork/soft/collections/music.webp',
  comedy: '/assets/artwork/soft/collections/comedy.webp',
  tech: '/assets/artwork/soft/collections/tech.webp',
  sports: '/assets/artwork/soft/categories/sports.webp',
  gaming: '/assets/artwork/soft/categories/gaming.webp',
  art: '/assets/artwork/sunlit/categories/art.webp',
  college: '/assets/artwork/soft/collections/campus.webp',
  workshop: '/assets/artwork/sunlit/categories/workshop.webp',
  food: '/assets/artwork/soft/categories/food.webp',
  culture: '/assets/artwork/sunlit/categories/art.webp',
  business: '/assets/artwork/sunlit/categories/business.webp',
  outdoor: '/assets/artwork/soft/categories/outdoor.webp',
  community: '/assets/artwork/sunlit/categories/community.webp',
  networking: '/assets/artwork/sunlit/categories/networking.webp',
  webinar: '/assets/artwork/sunlit/categories/webinar.webp',
  'poster-business': '/assets/artwork/sunlit/posters/business.webp',
  'poster-summit': '/assets/artwork/sunlit/posters/summit.webp',
  'poster-networking': '/assets/artwork/sunlit/posters/networking.webp',
  'poster-community': '/assets/artwork/sunlit/posters/community.webp',
  'poster-workshop': '/assets/artwork/sunlit/posters/workshop.webp',
  'poster-art': '/assets/artwork/sunlit/posters/art.webp',
  family: '/assets/artwork/soft/collections/weekend.webp',
  celebration: '/assets/artwork/soft/empty-states/confirmation.webp',
  weekend: '/assets/artwork/soft/collections/weekend.webp',
  'live-music': '/assets/artwork/soft/collections/music.webp',
  campus: '/assets/artwork/soft/collections/campus.webp',
  techies: '/assets/artwork/soft/collections/tech.webp',
  'comedy-stage': '/assets/artwork/soft/collections/comedy.webp',
  group: '/assets/artwork/soft/collections/group.webp',
  free: '/assets/artwork/soft/collections/free.webp',
  calendar: '/assets/artwork/soft/empty-states/empty-calendar.webp',
  saved: '/assets/artwork/soft/empty-states/saved.webp',
  search: '/assets/artwork/soft/empty-states/search.webp',
  onboarding: '/assets/artwork/soft/onboarding/welcome.webp',
  confirmation: '/assets/artwork/soft/empty-states/confirmation.webp',
  'free-promotion': '/assets/artwork/soft/homepage/free.webp',
  'business-promotion': '/assets/artwork/soft/homepage/business.webp',
} as const;
export type ArtworkKind = keyof typeof artworkAssets;
export const PaintedArtwork = memo(function PaintedArtwork({
  kind,
  className = '',
  priority = false,
  eager = false,
  sizes,
}: {
  kind: ArtworkKind;
  className?: string;
  priority?: boolean;
  eager?: boolean;
  sizes?: string;
}) {
  const src = artworkAssets[kind];
  const [width, height, small, medium] = src.includes('/posters/')
    ? [1440, 960, 480, 810]
    : src.includes('/sunlit/categories/')
      ? [540, 360, 270]
      : src.includes('/categories/')
        ? [512, 512, 256]
        : src.includes('/collections/')
          ? [1200, 600, 640]
          : src.includes('/homepage/')
            ? [560, kind === 'free-promotion' ? 562 : 560]
            : [640, kind === 'onboarding' ? 960 : 640];
  return (
    <img
      className={`painted-artwork ${className}`}
      src={src}
      srcSet={
        small
          ? [
              `${src.replace('.webp', '-small.webp')} ${small}w`,
              medium && `${src.replace('.webp', '-medium.webp')} ${medium}w`,
              `${src} ${width}w`,
            ]
              .filter(Boolean)
              .join(', ')
          : undefined
      }
      sizes={
        small
          ? (sizes ??
            (src.includes('/categories/')
              ? '(max-width:700px) 140px, 220px'
              : '(max-width:700px) 90vw, 640px'))
          : undefined
      }
      width={width}
      height={height}
      alt=""
      aria-hidden="true"
      loading={priority || eager ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
    />
  );
});
