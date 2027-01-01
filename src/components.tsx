import { useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { CircleX, Crown, Layers3, X, Zap } from 'lucide-react';
import { ADD_CARDS, MAX_QUICK_POINTS, NUMBER_CARDS, calculateCards, scoreDraft } from './scoring';
import type { Draft, Mode, Player } from './scoring';

export function Avatar({ player }: { player: Player }) {
  return <span className="avatar" style={{ backgroundColor: 'hsl(' + player.hue + ' 75% 84%)', color: 'hsl(' + player.hue + ' 55% 20%)' }} aria-hidden="true">
    {player.name.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase()}
  </span>;
}

export function Modal({ title, children, close, focus }: { title: string; children: ReactNode; close: () => void; focus?: RefObject<HTMLInputElement | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const scrollY = window.scrollY;
    document.body.style.setProperty('--locked-scroll', '-' + scrollY + 'px');
    document.body.classList.add('modal-open');
    element.showModal();
    focus?.current?.focus();
    return () => {
      if (element.open) element.close();
      document.body.classList.remove('modal-open');
      document.body.style.removeProperty('--locked-scroll');
      window.scrollTo(0, scrollY);
    };
  }, [focus]);
  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); close(); }} onClick={event => {
    if (event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    }
  }}>
    <div className="modal-head"><h2>{title}</h2><button className="icon-button" aria-label="Close" onClick={close}><X size={21} /></button></div>
    {children}
  </dialog>;
}

export function ModePicker({ mode, change, label }: { mode: Mode; change: (mode: Mode) => void; label: string }) {
  return <div className="segmented" role="group" aria-label={label}>
    <button type="button" aria-pressed={mode === 'quick'} onClick={() => change('quick')}><Zap size={15} /> Quick Entry</button>
    <button type="button" aria-pressed={mode === 'cards'} onClick={() => change('cards')}><Layers3 size={15} /> Card Calculator</button>
  </div>;
}

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export function RoundEntry({ player, dealer, draft, mode, total, target, missing, change, manage, setDealer }: {
  player: Player;
  dealer: boolean;
  draft: Draft;
  mode: Mode;
  total: number;
  target: number;
  missing: boolean;
  change: (fields: Partial<Draft>) => void;
  manage: () => void;
  setDealer: () => void;
}) {
  const score = scoreDraft(draft, mode);
  const formula = calculateCards(draft.numbers, draft.adds, draft.double, draft.bust);
  const invalidQuick = mode === 'quick' && !draft.bust && !!draft.quick.trim() && !score;
  const errorId = 'points-error-' + player.id;
  return <article className={'entry panel' + (missing ? ' missing' : '')} id={'entry-' + player.id}>
    <div className="entry-heading">
      <button className="player-name" onClick={manage} aria-label={'Manage ' + player.name}><Avatar player={player} /><span>{player.name}</span></button>
      <button className={'dealer-tag' + (dealer ? ' current' : '')} type="button" onClick={setDealer} aria-pressed={dealer} aria-label={dealer ? player.name + ' is the dealer' : 'Set ' + player.name + ' as dealer'}>
        <Crown size={17} />{dealer && <span>Dealer</span>}
      </button>
      <div className="entry-points"><strong>{score?.points ?? '—'}</strong><small>PTS</small></div>
    </div>
    <div className="entry-summary"><span><strong>{total} pts</strong> total · {total >= target ? 'Target reached' : (target - total) + ' pts to target'}</span>
      {missing && <span className="stat bust">Needs score</span>}
    </div>
    <ModePicker mode={mode} label={player.name + ' scoring mode'} change={mode => change({ mode })} />
    {mode === 'quick' ? <><div className="quick-row">
      <label>Round points<input type="text" inputMode="numeric" placeholder="Score" value={draft.quick} disabled={draft.bust}
        aria-invalid={invalidQuick || missing || undefined} aria-describedby={invalidQuick ? errorId : undefined} onChange={event => change({ quick: event.target.value })} /></label>
      <button className="pill-button flip" type="button" aria-pressed={draft.flip && !draft.bust} disabled={draft.bust} onClick={() => change({ flip: !draft.flip })}><Zap size={16} /> +15 Flip 7</button>
    </div>{invalidQuick && <p className="error" id={errorId}>Enter a whole number from 0 to {MAX_QUICK_POINTS} points, including the Flip 7 bonus.</p>}</> : <div className="card-controls">
      <div className="card-label"><span>Number cards</span><span>{draft.numbers.length} / 7</span></div>
      <div className="card-grid" role="group" aria-label="Number cards">
        {NUMBER_CARDS.map(value => <button key={value} type="button" className="pick-card" disabled={draft.bust || (draft.numbers.length >= 7 && !draft.numbers.includes(value))} aria-pressed={draft.numbers.includes(value) && !draft.bust} onClick={() => change({ numbers: toggle(draft.numbers, value) })}>{value}</button>)}
      </div>
      <div className="card-label">Modifiers</div>
      <div className="card-grid" role="group" aria-label="Modifiers">
        <button className="pick-card modifier" type="button" disabled={draft.bust} aria-pressed={draft.double && !draft.bust} onClick={() => change({ double: !draft.double })}>×2</button>
        {ADD_CARDS.map(value => <button key={value} type="button" className="pick-card modifier" disabled={draft.bust} aria-pressed={draft.adds.includes(value) && !draft.bust} onClick={() => change({ adds: toggle(draft.adds, value) })}>+{value}</button>)}
      </div>
      <div className="formula" aria-live="polite">
        {draft.bust ? 'Busted = 0' : formula.base + ' × ' + (draft.double ? 2 : 1) + ' + ' + formula.addition + (formula.flip ? ' + 15 (Flip 7!)' : '') + ' = ' + formula.points}
      </div>
    </div>}
    <button className="pill-button bust" type="button" aria-pressed={draft.bust} onClick={() => change({ bust: !draft.bust })}><CircleX size={16} /> {draft.bust ? 'Busted · 0 pts' : 'Bust (0 pts)'}</button>
  </article>;
}
