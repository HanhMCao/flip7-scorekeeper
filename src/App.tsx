import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, BookOpen, Check, ChevronRight, CircleHelp, Clipboard, Crown, History, ListOrdered, Moon, Plus, Settings, Sparkles, Sun, Target, Trophy, Undo2, Users, Zap } from 'lucide-react';
import { Avatar, Modal, ModePicker, RoundEntry } from './components';
import { finishRound, loadGame, resetGame, storeGame } from './game';
import { calculateQuick, emptyDraft, nextDealer, scoreDraft, standings, winners } from './scoring';
import type { Draft, Player, Score } from './scoring';

type Tab = 'round' | 'standings' | 'history';
type Overlay = 'rules' | 'settings' | 'add' | 'player' | 'edit' | 'winner' | 'restart' | null;
type EditScore = { points: string; flip: boolean; bust: boolean };
const tabs = [
  { id: 'round', label: 'Score Round', icon: Zap },
  { id: 'standings', label: 'Standings', icon: ListOrdered },
  { id: 'history', label: 'History', icon: History },
] as const;

export function App() {
  const [game, setGame] = useState(loadGame);
  const [tab, setTab] = useState<Tab>('round');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [name, setName] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [target, setTarget] = useState('');
  const [editIndex, setEditIndex] = useState(0);
  const [editScores, setEditScores] = useState<Record<string, EditScore>>({});
  const [error, setError] = useState('');
  const [roundError, setRoundError] = useState('');
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState(true);
  const players = game.players.filter(player => !player.removed);
  const roundNumber = game.rounds.length + 1;
  const ranked = standings(game.players, game.rounds);
  const champions = winners(game.players, game.rounds, game.target);
  const winKey = champions.map(player => player.id).join(',');
  const dealer = players.find(player => player.id === game.dealer);
  const ready = players.filter(player => {
    const draft = game.drafts[player.id] ?? emptyDraft;
    return scoreDraft(draft, draft.mode ?? game.mode) !== null;
  }).length;
  const activePlayer = players.find(player => player.id === playerId);

  useEffect(() => {
    setSaved(storeGame(game));
    document.documentElement.dataset.theme = game.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', game.theme === 'dark' ? '#171a18' : '#f7f5ee');
  }, [game]);

  useEffect(() => {
    if (winKey) setOverlay('winner');
    else setOverlay(current => current === 'winner' ? null : current);
  }, [winKey]);

  function open(next: Overlay) {
    setError('');
    setOverlay(next);
  }

  function changeDraft(id: string, fields: Partial<Draft>) {
    setRoundError('');
    setGame(current => ({
      ...current,
      drafts: { ...current.drafts, [id]: { ...(current.drafts[id] ?? emptyDraft), ...fields } },
    }));
  }

  function submitRound() {
    const result = finishRound(game);
    if ('missing' in result) {
      setRoundError(result.missing.length ? 'Enter a valid score or mark Bust for: ' + result.missing.join(', ') + '.' : 'Add a player before finishing the round.');
      return;
    }
    setGame(result.game);
    setRoundError('');
    setNotice('Round ' + roundNumber + ' saved.');
    setTab('standings');
  }

  function submitPlayer(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('Enter a player name.'); return; }
    if (overlay === 'add') {
      const player: Player = {
        id: globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2),
        name: clean, hue: (game.players.length * 137.508 + 152) % 360,
      };
      setGame(current => ({ ...current, players: [...current.players, player], dealer: current.dealer ?? player.id }));
    } else {
      setGame(current => ({ ...current, players: current.players.map(player => player.id === playerId ? { ...player, name: clean } : player) }));
    }
    setRoundError('');
    open(null);
  }

  function manage(player: Player) {
    setPlayerId(player.id);
    setName(player.name);
    open('player');
  }

  function removePlayer() {
    const updated = game.players.map(player => player.id === playerId ? { ...player, removed: true } : player);
    setGame({ ...game, players: updated, dealer: game.dealer === playerId ? nextDealer(updated, playerId) : game.dealer });
    setRoundError('');
    open(null);
  }

  function submitTarget(event: FormEvent) {
    event.preventDefault();
    const value = Number(target);
    if (!/^\d+$/.test(target.trim()) || !Number.isSafeInteger(value) || value < 1) {
      setError('Enter a positive whole number for the target.');
      return;
    }
    setGame({ ...game, target: value });
    open(null);
  }

  function editRound(index: number) {
    setEditIndex(index);
    setEditScores(Object.fromEntries(Object.entries(game.rounds[index].scores).map(([id, score]) => [id, { ...score, points: String(score.points) }])));
    open('edit');
  }

  function submitEdit(event: FormEvent) {
    event.preventDefault();
    const scores: Record<string, Score> = {};
    for (const [id, edit] of Object.entries(editScores)) {
      const score = calculateQuick(edit.points, false, edit.bust);
      if (!score) { setError('Enter valid whole-number scores for all players.'); return; }
      scores[id] = { ...score, flip: edit.flip && !edit.bust };
    }
    setGame({ ...game, rounds: game.rounds.map((round, index) => index === editIndex ? { ...round, scores } : round) });
    setNotice('Round ' + (editIndex + 1) + ' updated.');
    open(null);
  }

  function undo() {
    const last = game.rounds.at(-1);
    if (!last) return;
    setGame({ ...game, rounds: game.rounds.slice(0, -1), dealer: players.some(player => player.id === last.dealer) ? last.dealer : nextDealer(game.players, last.dealer) });
    setNotice('Round ' + game.rounds.length + ' undone.');
  }

  function restart(keepPlayers: boolean) {
    setGame(resetGame(game, keepPlayers));
    setRoundError('');
    setNotice('');
    setTab('round');
    open(null);
  }

  async function copyResults() {
    const rows = ranked.map(player => player.rank + '. ' + player.name + ' — ' + player.total + ' pts');
    const result = 'Flip 7 · ' + game.rounds.length + ' ' + (game.rounds.length === 1 ? 'round' : 'rounds') + ' · Target ' + game.target + '\n' + rows.join('\n') +
      (champions.length ? '\nWinner' + (champions.length > 1 ? 's: ' : ': ') + champions.map(player => player.name).join(', ') : '');
    try {
      await navigator.clipboard.writeText(result);
      setNotice('Results copied.');
    } catch {
      const copy = window.prompt('Copy your Flip 7 results:', result);
      if (copy !== null) setNotice('Results ready to share.');
    }
  }

  const seatingRows = players.flatMap(player => ranked.filter(row => row.id === player.id));
  const leaders = game.sort === 'score' ? ranked : seatingRows;
  const historyPlayers = game.players.filter(player => game.rounds.some(round => round.scores[player.id]));
  const awards = [
    { label: 'Highest Round', icon: Trophy, value: (player: typeof ranked[number]) => player.best },
    { label: 'Most Flip 7s', icon: Sparkles, value: (player: typeof ranked[number]) => player.flips },
    { label: 'Most Busts', icon: Zap, value: (player: typeof ranked[number]) => player.busts },
  ];

  return <>
    <header className="site-header">
      <div className="shell header-inner">
        <div className="brand"><span className="brand-mark" aria-hidden="true"><b>7</b></span><div>Flip <strong>7</strong><small>SCOREKEEPER</small></div></div>
        <div className="header-actions">
          <button className="icon-button" aria-label="Quick rules" title="Quick rules" onClick={() => open('rules')}><CircleHelp size={21} /></button>
          <button className="icon-button" aria-label={game.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} onClick={() => setGame({ ...game, theme: game.theme === 'light' ? 'dark' : 'light' })}>{game.theme === 'light' ? <Moon size={20} /> : <Sun size={21} />}</button>
          <button className="icon-button" aria-label="Game settings" title="Game settings" onClick={() => { setTarget(String(game.target)); open('settings'); }}><Settings size={21} /></button>
        </div>
      </div>
    </header>
    <main className="shell">
      <section className="hero" aria-label="Game summary">
        <div className="deck-art" aria-hidden="true"><span /><span /><span>7<small>✦</small></span></div>
        <div className="eyebrow"><span /> GAME NIGHT</div>
        <h1>{champions.length ? 'Game complete!' : 'Round ' + roundNumber}</h1>
        <div className="hero-meta"><span><Target size={16} /> First to {game.target} pts</span>{dealer && <span><Crown size={17} /> Dealer: {dealer.name}</span>}</div>
      </section>

      <nav className="tabs" aria-label="Scorekeeper sections">
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon size={18} /> {label}</button>)}
      </nav>

      {tab === 'round' && <>
        <div className="section-heading"><div><h2>Round scores</h2><p>{players.length ? 'Enter a score or select each player’s cards.' : 'Add your players to start counting points.'}</p></div>
          <button className="button secondary" onClick={() => { setName(''); open('add'); }}><Plus size={18} /> Add Player</button>
        </div>
        {players.length ? <>
          <div className="mode-line"><span>Scoring mode for everyone</span>
            <ModePicker mode={game.mode} label="Scoring mode for everyone" change={mode => {
              setRoundError('');
              setGame({ ...game, mode, drafts: Object.fromEntries(Object.entries(game.drafts).map(([id, draft]) => [id, { ...draft, mode: undefined }])) });
            }} />
          </div>
          <div className="entries">
            {players.map(player => {
              const draft = game.drafts[player.id] ?? emptyDraft;
              return <RoundEntry key={player.id} player={player} dealer={player.id === game.dealer} draft={draft} mode={draft.mode ?? game.mode}
                change={fields => changeDraft(player.id, fields)} manage={() => manage(player)} setDealer={() => setGame({ ...game, dealer: player.id })} />;
            })}
          </div>
        </> : <div className="panel empty"><span className="empty-icon"><Users size={27} /></span><h3>Pull up a chair</h3><p>Add everyone who’s playing. You can change the lineup anytime.</p>
          <button className="button primary" onClick={() => { setName(''); open('add'); }}><Plus size={19} /> Add First Player</button>
        </div>}
      </>}

      {tab === 'standings' && <>
        <div className="section-heading"><div><h2>Standings</h2><p>Watch the race to {game.target} points.</p></div>
          {ranked.length > 0 && <button className="button secondary" onClick={copyResults}><Clipboard size={17} /> Copy Results</button>}
        </div>
        {leaders.length > 0 ? <>
          <div className="segmented sort" role="group" aria-label="Standings order">
            <button aria-pressed={game.sort === 'score'} onClick={() => setGame({ ...game, sort: 'score' })}>Sort by Score</button>
            <button aria-pressed={game.sort === 'seating'} onClick={() => setGame({ ...game, sort: 'seating' })}>Seating Order</button>
          </div>
          <div className="entries">
            {leaders.map(player => <article key={player.id} className="panel standing">
              <div className="standing-top"><span className="rank">#{player.rank}</span><Avatar player={player} /><div className="standing-name"><strong>{player.name}</strong>{dealer?.id === player.id && <small><Crown size={14} /> Dealer</small>}</div>
                <div className="entry-points"><strong>{player.total}</strong><small>PTS</small></div>
              </div>
              <progress value={Math.min(player.total, game.target)} max={game.target} aria-label={player.name + ' progress to ' + game.target + ' points'} />
              <div className="standing-bottom"><span>{player.total >= game.target ? 'Target reached!' : (game.target - player.total) + ' pts to target'}</span><div><span className="stat flip"><Sparkles size={13} /> {player.flips} Flip 7</span><span className="stat bust">{player.busts} Bust{player.busts === 1 ? '' : 's'}</span></div></div>
            </article>)}
          </div>
        </> : <div className="empty panel"><span className="empty-icon"><Trophy size={27} /></span><h3>No players yet</h3><p>Players and their totals will appear here as you play.</p></div>}
      </>}

      {tab === 'history' && <>
        <div className="section-heading"><div><h2>Round history</h2><p>Review or correct scores from earlier rounds.</p></div>
          {game.rounds.length > 0 && <button className="button secondary" onClick={undo}><Undo2 size={17} /> Undo Last</button>}
        </div>
        {game.rounds.length > 0 ? <div className="panel table-wrap" role="region" tabIndex={0} aria-label="Round scores, scroll for all players">
          <table><thead><tr><th scope="col">Round</th>{historyPlayers.map(player => <th scope="col" key={player.id}>{player.name}</th>)}<th scope="col">Edit</th></tr></thead>
            <tbody>{game.rounds.map((round, index) => <tr key={index}>
              <th scope="row">{index + 1}<small>{game.players.find(player => player.id === round.dealer)?.name ?? ''}</small></th>
              {historyPlayers.map(player => {
                const score = round.scores[player.id];
                return <td key={player.id}>{score?.points ?? '—'}{score?.flip && <small>Flip 7</small>}{score?.bust && <small>Bust</small>}</td>;
              })}
              <td><button className="icon-button" aria-label={'Edit round ' + (index + 1)} onClick={() => editRound(index)}><ChevronRight size={18} /></button></td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty panel"><span className="empty-icon"><History size={26} /></span><h3>No rounds yet</h3><p>Finish a round to see everybody’s scores here.</p></div>}
      </>}
      <div className="footer-note"><span><Check size={15} /> {saved ? 'Saved on this device' : 'Unable to save on this device'}</span><button onClick={() => open('rules')}><BookOpen size={15} /> Quick Rules</button></div>
      <p className="notice" role="status">{notice}</p>
    </main>

    {(champions.length > 0 || (tab === 'round' && players.length > 0)) && <div className="bottom-bar">
      <div className="shell">
        {roundError && tab === 'round' && <p className="error" role="alert">{roundError}</p>}
        <div className="bottom-inner"><span>{champions.length ? 'Game complete' : ready + ' / ' + players.length + ' scored'}</span>
          <button className="button primary" onClick={champions.length ? () => open('winner') : submitRound}>{champions.length ? 'View Winners' : 'Finish Round ' + roundNumber} {champions.length ? <Trophy size={18} /> : <ArrowRight size={18} />}</button>
        </div>
      </div>
    </div>}

    {(overlay === 'add' || (overlay === 'player' && activePlayer)) && <Modal key={overlay} title={overlay === 'add' ? 'Add a player' : 'Manage player'} close={() => open(null)}>
      <form onSubmit={submitPlayer} className="modal-form">
        <label>Player name<input autoFocus type="text" value={name} placeholder="e.g. Alex" maxLength={40} onChange={event => setName(event.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions">
          {overlay === 'player' && <button type="button" className="button danger" onClick={removePlayer}>Remove Player</button>}
          <button className="button primary" type="submit">{overlay === 'add' ? 'Add Player' : 'Save Name'}</button>
        </div>
      </form>
    </Modal>}

    {overlay === 'settings' && <Modal title="Game settings" close={() => open(null)}>
      <form onSubmit={submitTarget} className="modal-form">
        <label>Target score<input type="text" inputMode="numeric" value={target} onChange={event => setTarget(event.target.value)} /></label>
        <div className="presets">{[100, 200, 300].map(value => <button key={value} className="pill-button" type="button" aria-pressed={target === String(value)} onClick={() => setTarget(String(value))}>{value} pts</button>)}</div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions"><button className="button danger" type="button" onClick={() => open('restart')}>New Game</button><button className="button primary" type="submit">Save Settings</button></div>
      </form>
    </Modal>}

    {overlay === 'restart' && <Modal title="Start a new game?" close={() => open(null)}>
      <p>This clears scores and round history on this device.</p>
      <div className="modal-actions"><button className="button secondary" onClick={() => restart(true)}>Keep Players</button><button className="button primary" onClick={() => restart(false)}>New Game</button></div>
    </Modal>}

    {overlay === 'edit' && <Modal title={'Edit round ' + (editIndex + 1)} close={() => open(null)}>
      <form className="modal-form" onSubmit={submitEdit}>
        <p>Enter final points, including any 15-point Flip 7 bonus.</p>
        {historyPlayers.filter(player => editScores[player.id]).map(player => {
          const edit = editScores[player.id];
          const update = (changed: Partial<EditScore>) => setEditScores(current => ({ ...current, [player.id]: { ...current[player.id], ...changed } }));
          return <div className="edit-row" key={player.id}>
            <label>{player.name}<input type="text" inputMode="numeric" value={edit.bust ? '0' : edit.points} disabled={edit.bust} onChange={event => update({ points: event.target.value })} /></label>
            <button type="button" className="pill-button flip" aria-pressed={edit.flip && !edit.bust} disabled={edit.bust} onClick={() => update({ flip: !edit.flip })}>Flip 7</button>
            <button type="button" className="pill-button bust" aria-pressed={edit.bust} onClick={() => update({ bust: !edit.bust })}>Bust</button>
          </div>;
        })}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions"><button className="button primary" type="submit">Save Scores</button></div>
      </form>
    </Modal>}

    {overlay === 'rules' && <Modal title="Quick rules" close={() => open(null)}>
      <div className="rules">
        <h3>How to score</h3>
        <ol><li>If you bust, your entire round is worth 0.</li><li>Add up your number cards. If you have ×2, double only that sum.</li><li>Add the value of any +2, +4, +6, +8 or +10 cards.</li><li>Seven unique number cards (including 0) earn 15 extra points.</li></ol>
        <p>Once someone reaches the target at the end of a round, the highest total wins. Tied leaders share the win.</p>
        <h3>Number card count</h3>
        <p>There are twelve 12s, eleven 11s, and so on down to one 1, plus one 0.</p>
        <div className="count-grid">{Array.from({ length: 13 }, (_, index) => 12 - index).map(value => <span key={value}><b>{value}</b><small>×{value || 1}</small></span>)}</div>
      </div>
    </Modal>}

    {overlay === 'winner' && champions.length > 0 && <Modal title={champions.length > 1 ? 'We have co-winners!' : 'We have a winner!'} close={() => open(null)}>
      <div className="winner">
        <div className="confetti" aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <i key={i} style={{ left: (i * 19 % 97) + '%', animationDelay: (i % 5) * 90 + 'ms', backgroundColor: ['#f3bd51', '#82cba8', '#e78d83'][i % 3] }} />)}</div>
        <span className="empty-icon"><Trophy size={29} /></span><h3>{champions.map(player => player.name).join(' & ')}</h3><p>{champions[0].total} points</p>
      </div>
      <div className="awards">{awards.map(({ label, icon: Icon, value }) => {
        const highest = Math.max(0, ...ranked.map(value));
        return <div key={label}><Icon size={18} /><span>{label}<strong>{highest ? ranked.filter(player => value(player) === highest).map(player => player.name).join(', ') : 'None'}{highest > 0 ? ' · ' + highest : ''}</strong></span></div>;
      })}</div>
      <div className="winner-actions"><button className="button primary" onClick={() => restart(true)}>Play Again (Keep Players)</button><button className="button secondary" onClick={copyResults}><Clipboard size={17} /> Copy Results</button><button className="button secondary" onClick={() => open('restart')}>New Game</button></div>
      <p className="notice" role="status">{notice}</p>
    </Modal>}
  </>;
}
