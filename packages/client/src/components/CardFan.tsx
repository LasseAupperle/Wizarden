import { useState } from 'react';
import type { Card } from '@wizarden/shared';
import { sceneUrl, useLook } from '../lib/art.js';
import { useElementSize } from './game/useMedia.js';
import { CardView } from './CardView.js';

/** Drawn at a fixed size (phone design), then scaled as a whole to fit. */
const FAN_W = 340;
const FAN_H = 236;
const MAX_SCALE = 1.75;

const FAN: { card: Card; rot: number; dx: number; top: number; w: number }[] = [
  { card: { kind: 'jester', id: 'fan-1' }, rot: -20, dx: -118, top: 70, w: 92 },
  { card: { kind: 'special', id: 'fan-2', special: 'witch' }, rot: -10, dx: -70, top: 50, w: 92 },
  { card: { kind: 'special', id: 'fan-3', special: 'fairy' }, rot: 20, dx: 118, top: 70, w: 92 },
  { card: { kind: 'special', id: 'fan-4', special: 'dragon' }, rot: 10, dx: 70, top: 50, w: 92 },
  { card: { kind: 'wizard', id: 'fan-5' }, rot: 0, dx: 0, top: 6, w: 125 },
];

/** Five characters fanned out on the start screen, on the table of the look. */
export function CardFan() {
  const { stone, theme } = useLook();
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const { w, h } = useElementSize(el);
  // the Rune stone fan stands on a slab that needs a little room underneath
  const boxH = FAN_H + (stone ? 44 : 0);
  const scale = w && h ? Math.min(MAX_SCALE, w / FAN_W, h / boxH) : 1;
  return (
    <div ref={setEl} className="relative min-h-0 flex-1" aria-hidden>
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: FAN_W,
          height: boxH,
          transform: `translate(-50%, -50%) scale(${scale.toFixed(3)})`,
        }}
      >
        {stone ? (
          <img
            src={sceneUrl('slab-low', theme)}
            alt=""
            className="table-circle"
            style={{ width: 470, top: 208 }}
          />
        ) : (
          <img
            src={sceneUrl('circle', theme)}
            alt=""
            className="table-circle"
            style={{ width: 300, height: 300, top: 126 }}
          />
        )}
        {FAN.map(({ card, rot, dx, top, w: cw }) => (
          <div
            key={card.id}
            className="absolute"
            style={{ left: FAN_W / 2 + dx - cw / 2, top, transform: `rotate(${rot}deg)` }}
          >
            <CardView card={card} size={cw} decorative />
          </div>
        ))}
      </div>
    </div>
  );
}
