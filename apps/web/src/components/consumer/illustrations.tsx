import { memo } from 'react';
import { PaintedArtwork, type ArtworkKind } from './painted-art';
export type ArtKind = ArtworkKind;
export function categoryArt(slug = ''): ArtKind {
  if (/outdoor|adventure/.test(slug)) return 'outdoor';
  if (/music|concert/.test(slug)) return 'music';
  if (/comedy/.test(slug)) return 'comedy';
  if (/network/.test(slug)) return 'networking';
  if (/webinar/.test(slug)) return 'webinar';
  if (/tech/.test(slug)) return 'tech';
  if (/sport/.test(slug)) return 'sports';
  if (/workshop/.test(slug)) return 'workshop';
  if (/college/.test(slug)) return 'college';
  if (/gaming/.test(slug)) return 'gaming';
  if (/arts|art/.test(slug)) return 'art';
  if (/cultur/.test(slug)) return 'culture';
  if (/food/.test(slug)) return 'food';
  if (/family/.test(slug)) return 'family';
  if (/conference|business/.test(slug)) return 'business';
  return 'community';
}
export const Illustration = memo(function Illustration({
  kind = 'celebration',
  className = '',
}: {
  kind?: ArtKind;
  className?: string;
}) {
  return <PaintedArtwork kind={kind} className={`original-illustration ${className}`} />;
});
export function Decoration({ kind = 'celebration' }: { kind?: string }) {
  return (
    <svg
      className={`campaign-decoration decoration-${kind}`}
      viewBox="0 0 640 320"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m509 22 7 17 18 2-14 13 3 18-16-8-16 8 3-18-13-13 18-2Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="m30 232 4 11 12 1-9 8 2 12-10-6-10 6 2-12-9-8 12-1Z" fill="currentColor" />
      <path
        d="M450 269c-39-20-40-47-18-57 30-14 57 27 22 47s-67-10-49-44"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="5 5"
      />
      <path
        d="m556 213 13-18m-209-164 9 16m-305 8 8 16m37 209 17-8"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {kind === 'diya' && (
        <g stroke="currentColor" strokeWidth="3">
          <path d="M475 115c9 38 65 38 74 0Z" />
          <path d="M512 111c-22-20-2-35 0-48 17 20 23 33 0 48Z" />
          <path d="m478 163-16 12m85-12 16 12m-51-2v18" />
        </g>
      )}
      {kind === 'music' && (
        <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
          <path d="M485 144V87l49-12v57" />
          <ellipse cx="474" cy="146" rx="12" ry="8" />
          <ellipse cx="523" cy="134" rx="12" ry="8" />
          <path d="m550 35 22 12-37 74m47-67 24 9-58 72" opacity=".5" />
        </g>
      )}
      {kind === 'campus' && (
        <g stroke="currentColor" strokeWidth="3">
          <path d="m435 80 64 30 75-34m-130 9 9 27 18-14m11 6 12 27 16-20m14-6 20 20 5-33m13-7 17 19 4-31" />
          <path d="M493 156h42v38h-42z" />
          <path d="M506 156v-8h16v8" />
        </g>
      )}
      {kind === 'color' && (
        <g fill="currentColor" opacity=".55">
          <path d="M470 95c10-32 40-19 42 5 17-20 47-7 30 18 31 5 26 36-4 34-2 30-32 31-40 5-29 24-48-6-24-24-29-14-23-37-4-38Z" />
          <circle cx="563" cy="172" r="6" />
          <circle cx="458" cy="60" r="9" />
        </g>
      )}
      {kind === 'circuit' ? (
        <path d="M460 170h80v-70h70m-125 44h35v-37" stroke="currentColor" strokeWidth="2" />
      ) : kind === 'snow' ? (
        <path
          d="M445 105v37m-19-18h38m-31-12 25 25m-25 0 25-25"
          stroke="currentColor"
          strokeWidth="2"
        />
      ) : (
        <path
          d="M61 132c25-38 49-35 59-18m-59 18 4-19m-4 19 22-6"
          stroke="currentColor"
          strokeWidth="2"
        />
      )}
    </svg>
  );
}
