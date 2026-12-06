import { useEffect, useState } from "react";
import type { GameScore } from "./MatchResultForm";

type MatchGame = GameScore & { match_id: number; game_no: number; winner_id: number };
type LoadedGames = { key: string; byMatch: Map<number, MatchGame[]>; failed: boolean };

export function useMatchGames(api: string, tournamentId: number | undefined, completedIds: string) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadedGames>();
  const key = `${tournamentId}/${completedIds}/${attempt}`;
  useEffect(() => {
    if (!tournamentId || !completedIds) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${api}/tournaments/${tournamentId}/match-games`, { signal: controller.signal });
        if (!response.ok) throw new Error("match-games");
        const rows: MatchGame[] = await response.json();
        const byMatch = new Map<number, MatchGame[]>();
        for (const game of rows) {
          const group = byMatch.get(game.match_id);
          if (group) group.push(game);
          else byMatch.set(game.match_id, [game]);
        }
        if (!controller.signal.aborted) setLoaded({ key, byMatch, failed: false });
      } catch {
        if (!controller.signal.aborted) setLoaded({ key, byMatch: new Map(), failed: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [api, tournamentId, completedIds, key]);
  return { data: loaded?.key === key ? loaded : undefined, retry: () => setAttempt(n => n + 1) };
}

export function MatchGameScores({ matchId, team1, team2, scores }: {
  matchId: number; team1: string; team2: string; scores: ReturnType<typeof useMatchGames>;
}) {
  if (!scores.data) return <p role="status" className="small-text">Đang tải điểm từng ván…</p>;
  if (scores.data.failed) return (
    <div className="game-score-error" role="alert">Không tải được điểm từng ván.
      <button className="button secondary small" type="button" onClick={scores.retry}>Thử lại</button>
    </div>
  );
  const games = scores.data.byMatch.get(matchId);
  if (!games?.length) return null;
  return (
    <details className="game-score-details">
      <summary>Điểm từng ván ({games.length})</summary>
      <table className="game-score-table" aria-label={`Điểm từng ván trận ${matchId}`}>
        <thead><tr><th scope="col">Ván</th><th scope="col">{team1}</th><th scope="col">{team2}</th></tr></thead>
        <tbody>{games.map(game => (
          <tr key={game.game_no}><th scope="row">{game.game_no}</th><td>{game.score_team1}</td><td>{game.score_team2}</td></tr>
        ))}</tbody>
      </table>
    </details>
  );
}
