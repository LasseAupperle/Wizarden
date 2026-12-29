// Vampire — on play, copies the round's flipped trump-determining card and ALL
// its effects: strength, lead rule, declaration (colour, or Wizard/Jester) and
// what happens after the trick (Bomb, Juggler, Cloud, Witch). If that card was
// the Werewolf, playing the Vampire flips a fresh trump card (applying from this
// trick to round end) and copies that. Never forced to follow suit. Flipped =>
// chooseTrump. (The fresh flip happens in onPlay; everything else reads the
// current trump card, so the copy is stable for the rest of the trick.)

import { isSpecial } from '@wizarden/shared';
import { getBehavior } from './registry.js';
import type { CardBehavior, EngineCtx } from './types.js';

/** The behavior being copied, or null when the flipped card is no special. */
function copied(ctx: EngineCtx): CardBehavior | null {
  const tc = ctx.round.trumpCard;
  if (tc?.kind !== 'special' || tc.special === 'vampire') return null; // can't copy itself
  return getBehavior(tc.special);
}

export const vampire: CardBehavior = {
  special: 'vampire',
  onTrumpFlip: () => ({ type: 'chooseTrump' }),
  playChoice: (ctx) => copied(ctx)?.playChoice?.(ctx) ?? null,
  identity: (play, ctx) => {
    const special = copied(ctx);
    if (special) return special.identity(play, ctx);
    const tc = ctx.round.trumpCard;
    return tc ? ctx.identityOfCard(tc) : { kind: 'jester' }; // nothing to copy -> a Jester
  },
  leadConstraint: (play, ctx) => {
    const special = copied(ctx);
    if (special) return special.leadConstraint(play, ctx);
    const tc = ctx.round.trumpCard;
    if (tc?.kind === 'number') return { type: 'followSuit', suit: tc.suit };
    return { type: tc?.kind === 'wizard' ? 'asWizard' : 'asJester' };
  },
  handlesStage: (stage, ctx) => copied(ctx)?.handlesStage?.(stage, ctx) ?? false,
  onStage: (stage, ctx, play) => copied(ctx)?.onStage?.(stage, ctx, play),
  onPlay: (ctx, play) => {
    const tc = ctx.round.trumpCard;
    if (!tc || !isSpecial(tc, 'werewolf')) return;
    // Werewolf was the flipped card: flip a fresh trump card for the rest of the round.
    const fresh = ctx.round.pile.shift();
    if (!fresh) return;
    ctx.round.trumpCard = fresh;

    if (fresh.kind === 'number') {
      ctx.round.trumpSuit = fresh.suit;
    } else if (fresh.kind === 'jester') {
      ctx.round.trumpSuit = null;
    } else {
      // Wizard or a special: a Wizard (or any special whose flip is chooseTrump)
      // lets the Vampire's player choose the new trump colour; the round code
      // pauses the trick on this decision and resumes it once resolved. If the
      // copied card needs a declaration too, that is asked right after.
      const choose =
        fresh.kind === 'wizard' || getBehavior(fresh.special).onTrumpFlip().type === 'chooseTrump';
      if (choose) {
        ctx.round.trumpSuit = null; // open until chosen
        ctx.raiseDecision({ kind: 'chooseTrump', seat: play.seat });
      } else {
        ctx.round.trumpSuit = null; // fairy/bomb/witch flipped => no trump
      }
    }
  },
};
