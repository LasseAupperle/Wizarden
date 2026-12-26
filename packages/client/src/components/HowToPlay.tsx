import { SpecialList } from './SpecialList.js';

/** Quick reference (§13). Original summary — flow, scoring, and the 9 specials. */
export function HowToPlay() {
  return (
    <div className="space-y-3.5 text-[17px] leading-snug">
      <section>
        <h3 className="head mb-1 text-xl">The goal</h3>
        <p>
          Each round you predict exactly how many tricks you'll win. You only score well when your
          prediction is spot on. The most experience points after the final round wins.
        </p>
      </section>
      <section>
        <h3 className="head mb-1 text-xl">A round</h3>
        <p>
          Deal one more card each round. The top undealt card sets the trump colour. Predict your
          tricks (clockwise of the dealer first), then play tricks: follow the led colour if you
          can; Wizards and Jesters may always be played. Highest Wizard wins, else highest trump,
          else highest card of the led colour.
        </p>
      </section>
      <section>
        <h3 className="head mb-1 text-xl">Scoring</h3>
        <p>
          Correct prediction: <span className="font-bold text-positive">20 + 10 × your bid</span> (a
          correct 0 scores 20). Wrong:{' '}
          <span className="font-bold text-negative">−10 for every trick over or under</span>.
        </p>
      </section>
      <section>
        <h3 className="head mb-1 text-xl">Special cards</h3>
        <SpecialList />
      </section>
    </div>
  );
}
