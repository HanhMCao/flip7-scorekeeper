import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Crown, Layers3, X } from 'lucide-react';
import { ADD_CARDS, FLIP_7_CARD_COUNT, MAX_QUICK_POINTS, NUMBER_CARDS, calculateCards, canToggleNumber, emptyDraft, scoreDraft } from './scoring';
import type { Draft, Player } from './scoring';

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}>
    <div className="dialog-head"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X size={20} /></button></div>
    {children}
  </dialog>;
}

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export function PlayerCard({ player, total, leading, draft, missing, finished, change, remove }: {
  player: Player;
  total: number;
  leading: boolean;
  draft: Draft;
  missing: boolean;
  finished: boolean;
  change: (draft: Draft) => void;
  remove: () => void;
}) {
  const [showCards, setShowCards] = useState(false);
  const score = scoreDraft(draft);
  const points = draft.bust ? '0' : draft.mode === 'cards' || (draft.flip && score) ? score?.points ?? '' : draft.quick;
  const invalid = !draft.bust && draft.mode !== 'cards' && !!draft.quick.trim() && !score;
  const tooManyCards = !draft.bust && draft.mode === 'cards' && new Set(draft.numbers).size > FLIP_7_CARD_COUNT;
  const errorId = 'score-error-' + player.id;
  const pickerId = 'cards-' + player.id;
  const formula = calculateCards(draft.numbers, draft.adds, draft.double, draft.bust);

  function pick(fields: Partial<Draft>) {
    change({ ...draft, ...fields, mode: 'cards', quick: '', flip: false });
  }

  return <article className={'player' + (missing ? ' needs-score' : '')} id={'player-' + player.id}>
    <div className="player-heading">
      <div className="player-name">
        {!finished && <button type="button" className="icon remove" aria-label={'Remove ' + player.name} onClick={remove}><X size={17} /></button>}
        <h2>{player.name}</h2>
        {leading && <Crown className="crown" size={16} role="img" aria-label="Leading" />}
      </div>
      <p className="total" aria-label={total + ' total points'}><strong>{total}</strong><span>pts</span></p>
    </div>

    {!finished && <>
      <div className="score-row">
        <input type="text" inputMode="numeric" placeholder="Score" aria-label={player.name + ' round score'} value={points}
          aria-invalid={invalid || tooManyCards || missing || undefined} aria-describedby={invalid || tooManyCards ? errorId : undefined} disabled={draft.bust}
          onChange={event => change({ ...emptyDraft, quick: event.target.value })} />
        <button type="button" className="secondary bust" aria-pressed={draft.bust} onClick={() => change({ ...draft, bust: !draft.bust })}>Bust</button>
        <button type="button" className="secondary" aria-expanded={showCards} aria-controls={pickerId} onClick={() => setShowCards(!showCards)}><Layers3 size={16} aria-hidden="true" /> Cards</button>
      </div>
      {invalid && <p id={errorId} className="error">Enter a whole number from 0 to {MAX_QUICK_POINTS}.</p>}
      {tooManyCards && <p id={errorId} className="error">Open Cards and deselect numbers until at most {FLIP_7_CARD_COUNT} remain.</p>}
      {showCards && <div className="picker" id={pickerId}>
        <div className="card-grid" role="group" aria-label="Number cards">
          {NUMBER_CARDS.map(number => <button key={number} type="button" aria-pressed={draft.numbers.includes(number)}
            disabled={draft.bust || !canToggleNumber(draft.numbers, number)}
            onClick={() => pick({ numbers: toggle(draft.numbers, number) })}>{number}</button>)}
        </div>
        <div className="card-grid modifiers" role="group" aria-label="Modifiers">
          <button type="button" aria-pressed={draft.double} disabled={draft.bust} onClick={() => pick({ double: !draft.double })}>×2</button>
          {ADD_CARDS.map(value => <button key={value} type="button" aria-pressed={draft.adds.includes(value)} disabled={draft.bust}
            onClick={() => pick({ adds: toggle(draft.adds, value) })}>+{value}</button>)}
        </div>
        <p className="formula" aria-live="polite">{draft.bust ? 'Bust = 0' : draft.mode === 'cards' && score
          ? <>{formula.base} × {draft.double ? 2 : 1} + {formula.addition}{formula.flip && <> + <span className="flip-bonus">15 (Flip 7)</span></>} = {formula.points}</>
          : 'Tap the cards you flipped.'}</p>
      </div>}
    </>}
  </article>;
}
