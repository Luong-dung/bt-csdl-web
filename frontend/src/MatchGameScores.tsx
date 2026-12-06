import { useEffect, useRef, useState } from "react";
import type { GameScore } from "./MatchResultForm";

type MatchGame = GameScore & { match_id: number; game_no: number; winner_id: number };

export type MatchGamesState = {
  tournamentId?: number;
  hasData: boolean;
  loading: boolean;
  failed: boolean;
  byMatch: Map<number, MatchGame[]>;
  retry: () => void;
};

type FetchMeta = {
  tournamentId?: number;
  coveredIds: Set<number>;
  lastAttempt: number;
  hasData: boolean;
};

export function useMatchGames(
  api: string,
  tournamentId: number | undefined,
  completedIds: number[]
): MatchGamesState {
  const [attempt, setAttempt] = useState(0);
  const completedKey = completedIds.join(",");
  const metaRef = useRef<FetchMeta>({ coveredIds: new Set(), lastAttempt: -1, hasData: false });
  const [state, setState] = useState<{
    tournamentId?: number;
    hasData: boolean;
    loading: boolean;
    failed: boolean;
    byMatch: Map<number, MatchGame[]>;
  }>({
    hasData: false,
    loading: false,
    failed: false,
    byMatch: new Map(),
  });

  useEffect(() => {
    if (!tournamentId) return;
    if (metaRef.current.tournamentId !== tournamentId) {
      metaRef.current = { tournamentId, coveredIds: new Set(), lastAttempt: -1, hasData: false };
    }
    const ids = completedKey ? completedKey.split(",").map(Number) : [];
    if (ids.length === 0) return;

    const hasUncovered = ids.some((id) => !metaRef.current.coveredIds.has(id));
    const isRetry = attempt > metaRef.current.lastAttempt && attempt > 0;
    if (!hasUncovered && !isRetry) return;

    const targetTid = tournamentId;
    const reqAttempt = attempt;
    const controller = new AbortController();

    setState((prev) =>
      prev.tournamentId === targetTid
        ? { ...prev, loading: true, failed: false }
        : { tournamentId: targetTid, hasData: false, loading: true, failed: false, byMatch: new Map() }
    );

    async function load() {
      try {
        const response = await fetch(`${api}/tournaments/${targetTid}/match-games`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("match-games");
        const rows: MatchGame[] = await response.json();
        const byMatch = new Map<number, MatchGame[]>();
        for (const game of rows) {
          const group = byMatch.get(game.match_id);
          if (group) group.push(game);
          else byMatch.set(game.match_id, [game]);
        }
        if (!controller.signal.aborted) {
          const nextCovered = new Set(
            metaRef.current.tournamentId === targetTid ? metaRef.current.coveredIds : []
          );
          for (const id of ids) nextCovered.add(id);
          for (const game of rows) nextCovered.add(game.match_id);
          metaRef.current = {
            tournamentId: targetTid,
            coveredIds: nextCovered,
            lastAttempt: reqAttempt,
            hasData: true,
          };
          setState({ tournamentId: targetTid, hasData: true, loading: false, failed: false, byMatch });
        }
      } catch {
        if (!controller.signal.aborted) {
          metaRef.current = {
            ...metaRef.current,
            tournamentId: targetTid,
            lastAttempt: reqAttempt,
          };
          setState((prev) =>
            prev.tournamentId === targetTid
              ? { ...prev, loading: false, failed: true }
              : { tournamentId: targetTid, hasData: false, loading: false, failed: true, byMatch: new Map() }
          );
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [api, tournamentId, completedKey, attempt]);

  const active = state.tournamentId === tournamentId ? state : undefined;
  return {
    tournamentId,
    hasData: active?.hasData ?? false,
    loading: active?.loading ?? false,
    failed: active?.failed ?? false,
    byMatch: active?.byMatch ?? new Map(),
    retry: () => setAttempt((n) => n + 1),
  };
}

export function MatchGameScoresStatus({
  scores,
  visible,
  section,
  announce = true,
}: {
  scores: MatchGamesState;
  visible: boolean;
  section: "bracket" | "matches";
  announce?: boolean;
}) {
  if (!visible) return null;
  if (!scores.hasData && scores.loading) {
    return (
      <p
        className="small-text muted game-scores-section-status"
        data-testid={`${section}-game-scores-status`}
        {...(announce ? { role: "status" as const } : {})}
      >
        Đang tải điểm từng ván…
      </p>
    );
  }
  if (scores.failed) {
    return (
      <div
        className="game-score-error game-scores-section-status"
        data-testid={`${section}-game-scores-status`}
        {...(announce ? { role: "alert" as const } : {})}
      >
        Không tải được điểm từng ván.
        <button className="button secondary small" type="button" onClick={scores.retry}>
          Thử lại
        </button>
      </div>
    );
  }
  return null;
}

export function MatchGameScores({
  matchId,
  team1,
  team2,
  scores,
}: {
  matchId: number;
  team1: string;
  team2: string;
  scores: MatchGamesState;
}) {
  if (!scores.hasData) return null;
  const games = scores.byMatch.get(matchId);
  if (!games?.length) return null;
  return (
    <details className="game-score-details">
      <summary>Điểm từng ván ({games.length})</summary>
      <table className="game-score-table" aria-label={`Điểm từng ván trận ${matchId}`}>
        <thead>
          <tr>
            <th scope="col">Ván</th>
            <th scope="col">{team1}</th>
            <th scope="col">{team2}</th>
          </tr>
        </thead>
        <tbody>
          {games.map((game) => (
            <tr key={game.game_no}>
              <th scope="row">{game.game_no}</th>
              <td>{game.score_team1}</td>
              <td>{game.score_team2}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
