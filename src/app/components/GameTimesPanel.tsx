import { useMemo } from 'react';
import { estimatedPlayMinutes } from '@/ingest/parse';
import type { Dataset } from '@/shared/types';
import { hasPlayTimeOverride, type GamePlayTimeOverrides } from '../state/gamePlayTimes';

interface Props {
  dataset: Dataset;
  overrides: GamePlayTimeOverrides;
  onChange: (gameId: number, minutes: number | null) => void;
}

/**
 * Per-game play time table: shows every game sorted alphabetically with its
 * export default time, and lets any game's time be overridden for all
 * time-based calculations.
 */
export const GameTimesPanel: React.FC<Props> = ({ dataset, overrides, onChange }) => {
  const games = useMemo(() => {
    return [...dataset.gamesById.values()]
      .map((game) => ({
        id: game.id,
        name: game.name.trim() || 'Unknown game',
        defaultMinutes: estimatedPlayMinutes(game),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [dataset.gamesById]);

  return (
    <section className="panel">
      <h2>Game Play Times</h2>
      <p className="panel-note">
        Minutes per play used for total time and tie-breakers. Edit any game to override its default.
      </p>
      {games.length === 0 ? (
        <p className="empty">No games found in this export.</p>
      ) : (
        <div className="game-times-wrap">
          <table className="game-times">
            <thead>
              <tr>
                <th>Game</th>
                <th>Default</th>
                <th>Time (min)</th>
              </tr>
            </thead>
            <tbody>
              {games.map((game) => {
                const edited = hasPlayTimeOverride(overrides, game.id);
                const value = edited ? String(overrides[String(game.id)]) : '';
                return (
                  <tr key={game.id}>
                    <td className="game-time-name" title={game.name}>
                      {game.name}
                    </td>
                    <td className="game-time-default">
                      {game.defaultMinutes !== null ? `${game.defaultMinutes} min` : '—'}
                    </td>
                    <td>
                      <div className="game-time-cell">
                        <input
                          className="game-time-input"
                          type="number"
                          min={0}
                          step="any"
                          value={value}
                          placeholder={game.defaultMinutes !== null ? String(game.defaultMinutes) : '—'}
                          aria-label={`Play time in minutes for ${game.name}`}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              onChange(game.id, null);
                              return;
                            }
                            const num = Number(raw);
                            if (Number.isFinite(num) && num >= 0) {
                              onChange(game.id, num);
                            }
                          }}
                        />
                        {edited && (
                          <button
                            type="button"
                            className="game-time-reset"
                            onClick={() => onChange(game.id, null)}
                            title="Reset to default time"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
