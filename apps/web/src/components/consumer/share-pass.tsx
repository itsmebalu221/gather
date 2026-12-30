'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Download, LockKeyhole, Share2 } from 'lucide-react';
import { Modal } from '../ui';
import { loadPassPhoto, type PassDetails } from './pass-designs';
import { drawStory, layoutName, layouts, type StoryLayout } from './story';
import s from './share-pass.module.css';

type StoryProps = { details: PassDetails; image: string };
type Card = { file: File; url: string; layout: StoryLayout; details: PassDetails; image: string };

export function StoryPicker({ details, image }: StoryProps) {
  const [layout, setLayout] = useState<StoryLayout>('signature');
  const [card, setCard] = useState<Card | null>(null);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const name = layoutName(layout, details.design);
  // Never offer the previous file while a new selection is being encoded.
  const current =
    card?.layout === layout && card.details === details && card.image === image ? card : null;

  useEffect(() => {
    let disposed = false;
    setFailed(false);
    setPhoto(null);
    loadPassPhoto(image)
      .then((img) => {
        if (!disposed) setPhoto(img);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
    };
  }, [image, attempt]);

  useEffect(() => {
    if (!photo) return;
    thumbs.current.forEach((canvas, i) => {
      if (canvas) drawStory(canvas, photo, details, layouts[i], 'thumbnail');
    });
  }, [photo, details]);

  useEffect(() => {
    let disposed = false;
    let url = '';
    setCard(null);
    setMessage('');
    if (!photo) return;
    try {
      const canvas = document.createElement('canvas');
      drawStory(canvas, photo, details, layout);
      canvas.toBlob((blob) => {
        if (disposed) return;
        if (!blob) return setFailed(true);
        const file = new File([blob], 'gather-story.png', { type: 'image/png' });
        url = URL.createObjectURL(file);
        setCard({ file, url, layout, details, image });
      }, 'image/png');
    } catch {
      setFailed(true);
    }
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [details, image, layout, photo]);

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: details.title });
    } catch (error) {
      if ((error as Error).name !== 'AbortError')
        setMessage('Sharing is unavailable here. Save the image to share it instead.');
    }
  }

  function move(step: number, focus = false) {
    const index = (layouts.indexOf(layout) + step + layouts.length) % layouts.length;
    setLayout(layouts[index]);
    if (focus) thumbs.current[index]?.closest('button')?.focus();
  }

  const native =
    current &&
    typeof navigator.share === 'function' &&
    navigator.canShare?.({ files: [current.file] });
  return (
    <div className={s.picker}>
      <div
        className={s.stage}
        onTouchStart={(event) => {
          const point = event.touches[0];
          touch.current =
            event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchEnd={(event) => {
          if (!touch.current) return;
          const point = event.changedTouches[0];
          const dx = point.clientX - touch.current.x;
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(point.clientY - touch.current.y))
            move(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        {failed ? (
          <div role="alert">
            Couldn’t create this story.
            <button type="button" onClick={() => setAttempt(attempt + 1)}>
              Try again
            </button>
          </div>
        ) : current ? (
          <img
            key={current.url}
            src={current.url}
            alt={name + ' story for ' + details.title + ', ' + details.when + ', ' + details.where}
            width="1080"
            height="1920"
          />
        ) : (
          <span role="status">Preparing story…</span>
        )}
      </div>
      <div className={s.panel}>
        <div className={s.heading}>
          <strong>Choose a design</strong>
          <span aria-live="polite">
            {layouts.indexOf(layout) + 1} / {layouts.length}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Story design"
          className={s.choices}
          onKeyDown={(event) => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
              event.preventDefault();
              event.stopPropagation();
              move(event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1, true);
            }
          }}
        >
          {layouts.map((option, i) => (
            <button
              type="button"
              key={option}
              role="radio"
              aria-checked={layout === option}
              tabIndex={layout === option ? 0 : -1}
              onClick={() => setLayout(option)}
            >
              <span className={s.thumb}>
                <canvas
                  ref={(node) => {
                    thumbs.current[i] = node;
                  }}
                  width={216}
                  height={384}
                  aria-hidden="true"
                />
                {layout === option && (
                  <span className={s.check}>
                    <Check size={13} strokeWidth={3.5} />
                  </span>
                )}
              </span>
              {layoutName(option, details.design)}
            </button>
          ))}
        </div>
        <div className={s.privacy}>
          <LockKeyhole size={15} />
          No QR code or booking details
        </div>
        <div className={s.actions}>
          {current ? (
            <>
              <a
                className={native ? s.secondary : s.primary}
                href={current.url}
                download={current.file.name}
              >
                <Download size={17} />
                Save story
              </a>
              {native && (
                <button type="button" className={s.primary} onClick={() => share(current.file)}>
                  <Share2 size={17} />
                  Share
                </button>
              )}
            </>
          ) : (
            <button type="button" className={s.primary} disabled>
              <Download size={17} />
              Save story
            </button>
          )}
        </div>
        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
}

export function SharePass({ details, image, onClose }: StoryProps & { onClose: () => void }) {
  return (
    <Modal
      wide
      title="Share your story"
      description="Instagram Stories & WhatsApp Status"
      onClose={onClose}
    >
      <StoryPicker key={image} details={details} image={image} />
    </Modal>
  );
}
