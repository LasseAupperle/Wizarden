import type { ReactNode } from 'react';
import {
  SUITS,
  type Card,
  type ClientGameState,
  type PlayChoice,
  type Suit,
} from '@wizarden/shared';
import { Hourglass } from 'lucide-react';
import { Button } from '../ui/Button.js';
import { CardView } from '../CardView.js';
import { SuitSign } from '../SuitSign.js';
import { cardName, suitName } from '../../lib/cardNames.js';
import { useT } from '../../lib/i18n.js';
import { cn } from '../../lib/cn.js';
import { intents } from '../../net/socket.js';
import { playPlaceCard } from '../../sound/placeCard.js';
import { nameOf } from './helpers.js';

/** The four colours, each with its sign, name and colour. */
function SuitRow({ onPick }: { onPick: (s: Suit) => void }) {
  const t = useT();
  return (
    <div className="grid grid-cols-2 gap-2 wide:flex">
      {SUITS.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onPick(s)}
          className="lift flex h-[50px] items-center justify-center gap-2.5 rounded-ui !border-2 px-3 text-[19px] font-bold transition active:scale-95 wide:px-5"
          style={{ borderColor: `var(--suit-${s})` }}
        >
          <span style={{ color: `var(--suit-${s})` }}>
            <SuitSign suit={s} size={24} />
          </span>
          {suitName(t, s)}
        </button>
      ))}
    </div>
  );
}

/** Play the card as a Wizard or as a Jester. */
function WizardOrJester({ onPick }: { onPick: (as: 'wizard' | 'jester') => void }) {
  const t = useT();
  return (
    <div className="flex gap-2">
      {(['wizard', 'jester'] as const).map((as) => (
        <button
          key={as}
          type="button"
          onClick={() => onPick(as)}
          className="lift flex min-w-0 flex-1 items-center justify-center gap-2.5 rounded-ui p-[7px] text-xl font-bold transition active:scale-95 wide:pr-5"
        >
          <CardView card={{ kind: as, id: `as-${as}` }} size="sm" decorative />
          {t(as === 'wizard' ? 'card_wizard' : 'card_jester')}
        </button>
      ))}
    </div>
  );
}

function Panel({
  title,
  text,
  compact,
  children,
}: {
  title: string;
  text: string;
  /** short on room: only the instruction and the buttons */
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <section
      className={cn(
        'choice-panel animate-pop wide:flex wide:max-w-full wide:items-center wide:gap-6 wide:px-5',
        // a narrow PC window: the text goes above the buttons
        'max-[1240px]:wide:flex-col max-[1240px]:wide:gap-2 max-[1240px]:wide:py-2',
        compact ? 'px-3 py-2' : 'p-3',
      )}
      aria-label={title}
    >
      <div className="text-center min-[1241px]:max-w-[20rem] min-[1241px]:text-left">
        {!compact && <h2 className="head text-[22px]">{title}</h2>}
        <p className={cn('mb-0 mt-px text-lg leading-tight', !!children && 'max-wide:mb-2.5')}>
          {text}
        </p>
      </div>
      {children}
    </section>
  );
}

function Step({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-md px-3 py-1 leading-tight',
        on
          ? 'border border-accent bg-accent font-bold text-accent-ink'
          : 'border border-dashed border-line font-semibold',
      )}
    >
      {children}
    </span>
  );
}

interface Props {
  game: ClientGameState;
  /** A card you're about to play that needs a choice first (Shapeshifter, Juggler,
   *  Cloud, or a Vampire copying one of them). */
  announce: { card: Card; choice: PlayChoice } | null;
  onCancelAnnounce: () => void;
  witchTake: string | null;
  setWitchTake: (id: string | null) => void;
  compact?: boolean;
}

/** Is there something for you to choose (besides a bid)? */
export const hasChoice = (game: ClientGameState, announce: Props['announce']): boolean =>
  !!announce || !!game.pendingDecision;

/**
 * Everything that asks you to choose, shown INLINE above your hand (never an
 * overlay), so your cards stay visible while you decide. Decisions that pick a
 * card use the cards themselves — the hand (Juggler, Witch give) or the table
 * (Witch take); this panel explains them.
 */
export function ActionPanel({
  game,
  announce,
  onCancelAnnounce,
  witchTake,
  setWitchTake,
  compact,
}: Props) {
  const t = useT();
  const decision = game.pendingDecision;
  const you = game.players.find((p) => p.seat === game.yourSeat);

  /** "Choose a colour…", and for a Vampire which card it is copying. */
  const askFor = (choice: PlayChoice, vampire: boolean) => {
    const ask = t(choice === 'suit' ? 'announceSuit' : 'playAs');
    return vampire && game.trumpCard
      ? `${t('vampireCopies', { name: cardName(t, game.trumpCard) })} ${ask}`
      : ask;
  };

  if (announce) {
    const { card, choice } = announce;
    const play = (d: Parameters<typeof intents.play>[1]) => {
      playPlaceCard();
      intents.play(card.id, d);
      onCancelAnnounce();
    };
    return (
      <Panel
        compact={compact}
        title={cardName(t, card)}
        text={askFor(choice, card.kind === 'special' && card.special === 'vampire')}
      >
        {choice === 'suit' ? (
          <SuitRow onPick={(suit) => play({ type: 'announceSuit', suit })} />
        ) : (
          <WizardOrJester onPick={(as) => play({ type: 'shapeshifter', as })} />
        )}
        <div className="-mb-2 mt-0.5 flex justify-center wide:m-0">
          <Button variant="link" onClick={onCancelAnnounce}>
            {t('cancel')}
          </Button>
        </div>
      </Panel>
    );
  }

  if (!decision) return null;
  if (decision.kind === 'chooseTrump') {
    return (
      <Panel compact={compact} title={t('yourDecision')} text={t('chooseTrump')}>
        <SuitRow onPick={(suit) => intents.resolve({ suit })} />
      </Panel>
    );
  }
  if (decision.kind === 'copyChoice') {
    // your Vampire is on the table and just copied a card that needs a choice
    return (
      <Panel compact={compact} title={t('sp_vampire')} text={askFor(decision.choice, true)}>
        {decision.choice === 'suit' ? (
          <SuitRow onPick={(suit) => intents.resolve({ suit })} />
        ) : (
          <WizardOrJester onPick={(as) => intents.resolve({ as })} />
        )}
      </Panel>
    );
  }
  if (decision.kind === 'werewolfSwap') {
    return (
      <Panel compact={compact} title={t('yourDecision')} text={t('werewolfSwap')}>
        <SuitRow onPick={(suit) => intents.resolve({ suit })} />
        <Button
          variant="secondary"
          className="mt-2 w-full wide:mt-0 wide:w-auto wide:whitespace-nowrap"
          onClick={() => intents.resolve({ suit: null })}
        >
          {t('noTrump')}
        </Button>
      </Panel>
    );
  }
  if (decision.kind === 'cloudAdjust') {
    const bid = you?.bid ?? 0;
    return (
      <Panel
        compact={compact}
        title={t('yourDecision')}
        text={t('cloudAdjust', { won: you?.tricksWon ?? 0, bid })}
      >
        <div className="flex justify-center gap-2">
          <Button
            variant="secondary"
            className="flex-1 whitespace-nowrap"
            disabled={bid === 0}
            onClick={() => intents.resolve({ delta: -1 })}
          >
            −1 → {Math.max(0, bid - 1)}
          </Button>
          <Button
            variant="secondary"
            className="flex-1 whitespace-nowrap"
            onClick={() => intents.resolve({ delta: 1 })}
          >
            +1 → {bid + 1}
          </Button>
        </div>
      </Panel>
    );
  }
  if (decision.kind === 'jugglerPass') {
    return <Panel compact={compact} title={t('yourDecision')} text={t('jugglerPass')} />;
  }
  // witchSwap: tap a card on the table, then one from your hand
  return (
    <Panel
      compact={compact}
      title={t('yourDecision')}
      text={t(witchTake ? 'witchGive' : 'witchTake')}
    >
      {!compact && (
        <div className="flex flex-wrap justify-center gap-2 text-[17px]">
          <Step on={!witchTake}>{t('stepTake')}</Step>
          <Step on={!!witchTake}>{t('stepGive')}</Step>
        </div>
      )}
      {witchTake && !compact && (
        <div className="-mb-2 flex justify-center wide:m-0">
          <Button variant="link" onClick={() => setWitchTake(null)}>
            {t('chooseOther')}
          </Button>
        </div>
      )}
    </Panel>
  );
}

/** Someone else is deciding (or you already did your part of a collective one). */
export function WaitingNote({ game }: { game: ClientGameState }) {
  const t = useT();
  const waiting = game.awaitingDecisionSeats.filter((s) => s !== game.yourSeat);
  if (game.pendingDecision || waiting.length === 0) return null;
  return (
    <p className="panel mx-auto mb-0 mt-0 flex w-fit items-center justify-center gap-2 px-3 py-1.5 text-[17px] font-semibold leading-tight">
      <Hourglass size={16} className="shrink-0" aria-hidden />
      {waiting.length === 1
        ? t('waitingFor', { name: nameOf(game, waiting[0]) })
        : t('waitingOthers')}
    </p>
  );
}
