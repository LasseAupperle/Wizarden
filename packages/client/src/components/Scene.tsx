import type { CSSProperties } from 'react';
import { sceneUrl, useLook } from '../lib/art.js';
import { cn } from '../lib/cn.js';
import { useIsWide } from './game/useMedia.js';

const CORNERS = ['', 'scaleX(-1)', 'scaleY(-1)', 'scale(-1)'];
const PLACES: CSSProperties[] = [
  { left: 0, top: 0 },
  { right: 0, top: 0 },
  { left: 0, bottom: 0 },
  { right: 0, bottom: 0 },
];

/** Width of the right-hand page (and of the content on it) on PC. */
export const SIDE_PAGE = 'clamp(17rem, 26.4vw, 23.75rem)';

interface Props {
  /** PC: a right-hand page this wide (CSS length). Phones always show one page. */
  rightPage?: string;
  /** PC Rune stone: a standing stone behind the right-hand content. */
  monolith?: boolean;
  /** PC Rune stone: move the moon to the right, clear of a title on the left */
  shifted?: boolean;
}

/** The decorative background of a screen in the player's look. */
export function Scene({ rightPage, monolith, shifted }: Props) {
  const { stone, theme } = useLook();
  const wide = useIsWide();

  if (stone) {
    return (
      <div className="scene" aria-hidden>
        <img
          src={sceneUrl(wide ? 'hills-wide' : 'hills', theme)}
          alt=""
          className={cn('hills', shifted && 'is-shifted')}
        />
        {wide && monolith && rightPage && (
          <div
            className="monolith"
            style={{ width: rightPage, right: '1.6rem', top: 'clamp(16px, 3.4svh, 40px)' }}
          />
        )}
      </div>
    );
  }

  const spread = wide && !!rightPage;
  return (
    <div className="scene" aria-hidden>
      <div className="book">
        <div className="book-pages" style={{ '--right-page': rightPage } as CSSProperties}>
          <div className={spread ? 'book-page is-left' : 'book-page'} />
          {spread && <div className="book-page is-right" />}
        </div>
        {!wide && <img src={sceneUrl('clasp', theme)} alt="" className="book-clasp" />}
        {PLACES.map((place, i) => (
          <img
            key={i}
            src={sceneUrl('corner', theme)}
            alt=""
            className="book-corner"
            style={{ ...place, transform: CORNERS[i] || undefined }}
          />
        ))}
      </div>
    </div>
  );
}
