import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CircleHelp, Plus, RotateCcw, Undo2 } from 'lucide-react';
import { Dialog, PlayerCard } from './components';
import { finishRound, loadGame, resetGame, storeGame, TARGET, undoRound } from './game';
import { emptyDraft, gameOutcome, scoreDraft, standings } from './scoring';
import type { Draft } from './scoring';

type Sheet = 'rules' | 'new' | 'undo' | null;

export function App() {
  const [game, setGame] = useState(loadGame);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [showMissing, setShowMissing] = useState(false);
  const [saved, setSaved] = useState(true);
  const nameInput = useRef<HTMLInputElement>(null);
  const players = game.players.filter(player => !player.removed);
  const round = game.rounds.length + 1;
  const ranked = standings(game.players, game.rounds);
  const totals = new Map(ranked.map(player => [player.id, player]));
  const outcome = gameOutcome(ranked, TARGET);
  const winner = outcome.status === 'won' ? outcome.winner : null;
  const finished = winner !== null;
  const missing = new Set(showMissing ? players.filter(player => !scoreDraft(game.drafts[player.id] ?? emptyDraft)).map(player => player.id) : []);
  const duplicateName = name.trim() && players.some(player => player.name.toLowerCase() === name.trim().toLowerCase());

  useEffect(() => { setSaved(storeGame(game)); }, [game]);

  function addPlayer(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setNameError('Enter a player name.');
    } else {
      const id = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
      setGame(current => ({ ...current, players: [...current.players, { id, name: clean }] }));
      setName('');
      setNameError('');
    }
    nameInput.current?.focus();
  }

  function removePlayer(id: string) {
    setGame(current => {
      const drafts = { ...current.drafts };
      delete drafts[id];
      return {
        ...current, drafts,
        players: current.players.map(player => player.id === id ? { ...player, removed: true } : player),
      };
    });
  }

  function changeDraft(id: string, next: Draft) {
    setGame(current => ({ ...current, drafts: { ...current.drafts, [id]: next } }));
  }

  function saveRound() {
    const result = finishRound(game);
    if ('missing' in result) {
      setShowMissing(true);
      document.getElementById('player-' + result.missing[0])?.scrollIntoView({ block: 'nearest' });
      return;
    }
    setGame(result.game);
    setShowMissing(false);
    window.scrollTo(0, 0);
  }

  function restart(keepPlayers: boolean) {
    setGame(current => resetGame(current, keepPlayers));
    setShowMissing(false);
    setName('');
    setNameError('');
    setSheet(null);
    window.scrollTo(0, 0);
  }

  function undo() {
    setGame(undoRound);
    setShowMissing(false);
    setSheet(null);
    window.scrollTo(0, 0);
  }

  return <main className="shell">
    <header className="top-bar">
      <div className="title"><h1>Flip <span>7</span></h1><span className="round-pill">Round {round}</span></div>
      <div className="top-actions">
        <button type="button" onClick={() => setSheet('rules')}><CircleHelp size={16} aria-hidden="true" /> Rules</button>
        <button type="button" onClick={() => setSheet('new')}><RotateCcw size={16} aria-hidden="true" /> New Game</button>
      </div>
    </header>

    {!finished && <form className="add-form" onSubmit={addPlayer}>
      <input ref={nameInput} aria-label="Player name" placeholder="Player name" value={name} maxLength={40}
        aria-invalid={!!nameError} aria-describedby={nameError ? 'name-error' : duplicateName ? 'name-warning' : undefined}
        onChange={event => { setName(event.target.value); setNameError(''); }} />
      <button className="primary" type="submit"><Plus size={18} aria-hidden="true" /> Add</button>
      {nameError && <p id="name-error" className="error" role="alert">{nameError}</p>}
      {duplicateName && <p id="name-warning" className="warning" role="status">A player already has that name.</p>}
    </form>}

    {winner && <section className="banner winner">
      <p role="status"><strong>🎉 {winner.name} wins with {winner.total} pts!</strong></p>
      <button className="primary" onClick={() => restart(true)}>Play Again</button>
    </section>}
    {outcome.status === 'tie-break' && <p className="banner tie" role="status"><strong>Tie-break round!</strong> Everyone plays again.</p>}

    {players.length ? <section className="players" aria-label="Player totals and round scores">
      {players.map(player => {
        const standing = totals.get(player.id)!;
        return <PlayerCard key={player.id + ':' + round} player={player} total={standing.total} leading={standing.total > 0 && standing.rank === 1}
          draft={game.drafts[player.id] ?? emptyDraft} missing={missing.has(player.id)} finished={finished}
          change={next => changeDraft(player.id, next)} remove={() => removePlayer(player.id)} />;
      })}
    </section> : <div className="empty"><h2>Add your first player</h2><p>Enter a name above. Add as many players as you like.</p></div>}

    {!saved && <p className="error" role="status">Scores can’t be saved on this device.</p>}

    {players.length > 0 && <footer className="bottom-bar">
      <div className="shell">
        {!finished && <p className={missing.size ? 'error' : 'hint'} role={missing.size ? 'status' : undefined}>
          {missing.size === 1 ? '1 player still needs a score.' : missing.size ? missing.size + ' players still need scores.' : 'Enter a score or tap Bust for everyone.'}
        </p>}
        <div className="round-actions">
          <button className="secondary" disabled={!game.rounds.length} onClick={() => setSheet('undo')}><Undo2 size={17} aria-hidden="true" /> Undo</button>
          {!finished && <button className="primary save" onClick={saveRound}>Save Round {round}</button>}
        </div>
      </div>
    </footer>}

    {sheet === 'rules' && <Dialog title="Quick rules" close={() => setSheet(null)}>
      <ol className="rules">
        <li>A duplicate number busts your hand for 0. If you have a Second Chance, discard it and the duplicate instead.</li>
        <li>You can hold only one Second Chance at a time. Give an extra to another active player without one, or discard it if no one can take it.</li>
        <li>Add your number cards, double only that sum if you have ×2, then add the + modifiers.</li>
        <li>Seven different numbers (including 0) add 15 points and immediately end the round for everyone.</li>
        <li>The sole leader at {TARGET}+ wins. If tied for the lead, everyone plays another round.</li>
      </ol>
    </Dialog>}
    {sheet === 'new' && <Dialog title="Start over?" close={() => setSheet(null)}>
      <p>Both choices reset scores and return to Round 1. Only Start Fresh clears the player list.</p>
      <div className="dialog-actions new-game-actions">
        <button className="primary" onClick={() => restart(true)}>Reset Scores (Keep Players)</button>
        <button className="secondary" onClick={() => restart(false)}>Start Fresh (Clear Players)</button>
      </div>
    </Dialog>}
    {sheet === 'undo' && <Dialog title="Undo the last round?" close={() => setSheet(null)}>
      <p>This removes round {round - 1} and clears any unfinished scores.</p>
      <div className="dialog-actions"><button className="secondary" onClick={() => setSheet(null)}>Cancel</button><button className="primary" onClick={undo}>Undo Round</button></div>
    </Dialog>}
  </main>;
}
