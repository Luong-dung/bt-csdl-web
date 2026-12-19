import { FormEvent, useState } from "react";

export type GameScore = { score_team1: number; score_team2: number };
export type ResultPayload = GameScore & { games?: GameScore[] };
type ScoreFields = { score_team1: string; score_team2: string };
const emptyFields: ScoreFields = { score_team1: "", score_team2: "" };
const sides = ["score_team1", "score_team2"] as const;

function readScore(raw: string) {
  const value = Number(raw);
  return /^\d+$/.test(raw) && Number.isInteger(value) && value <= 2147483647 ? value : null;
}

type Props = {
  matchId: number;
  team1: string;
  team2: string;
  source: "match" | "bracket";
  saving: boolean;
  canSubmit: boolean;
  error: string;
  onError: (message: string) => void;
  onSave: (result: ResultPayload) => void;
  onCancel: () => void;
};

export function MatchResultForm({ matchId, team1, team2, source, saving, canSubmit, error, onError, onSave, onCancel }: Props) {
  const [series, setSeries] = useState(emptyFields);
  const [includeGames, setIncludeGames] = useState(false);
  const [games, setGames] = useState<ScoreFields[]>([]);
  const first = readScore(series.score_team1);
  const second = readScore(series.score_team2);
  const validSeries = first !== null && second !== null && first !== second;
  const bestOf = validSeries ? 2 * Math.max(first, second) - 1 : 0;
  const gameCount = validSeries && bestOf <= 7 ? first + second : 0;
  const teamNames = [team1, team2];
  const drawMessage = "W45 không hỗ trợ kết quả hòa: tỉ số hai đội phải khác nhau.";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || !canSubmit) return;
    if (first === null || second === null) return onError("Nhập số nguyên từ 0 đến 2147483647 cho cả hai đội.");
    if (first === second) return onError(drawMessage);
    const result: ResultPayload = { score_team1: first, score_team2: second };
    if (includeGames) {
      if (bestOf > 7) return onError("Điểm từng ván hỗ trợ tối đa BO7 (4 ván thắng).");
      const scores: GameScore[] = [];
      for (let i = 0; i < gameCount; i++) {
        const a = readScore(games[i]?.score_team1 ?? "");
        const b = readScore(games[i]?.score_team2 ?? "");
        if (a === null || b === null) return onError(`Ván ${i + 1} cần điểm nguyên từ 0 đến 2147483647 cho cả hai đội.`);
        if (a === b) return onError(`Ván ${i + 1} không thể hòa.`);
        scores.push({ score_team1: a, score_team2: b });
      }
      if (scores.filter(game => game.score_team1 > game.score_team2).length !== first) {
        return onError("Số ván thắng của mỗi đội phải khớp với tỉ số trận.");
      }
      const last = scores[scores.length - 1];
      if ((last.score_team1 > last.score_team2) !== (first > second)) {
        return onError("Đội thắng trận phải thắng ván cuối.");
      }
      result.games = scores;
    }
    onSave(result);
  }

  return (
    <form className={source === "bracket" ? "bracket-inline-form" : "match-inline-result-form"}
      noValidate onSubmit={submit} data-testid={`${source}-result-form-${matchId}`}>
      <h5>Nhập kết quả trận #{matchId}</h5>
      {error && <div role="alert" className="error-banner" data-testid={`${source}-result-error-${matchId}`}>{error}</div>}
      <div className="match-result-grid">
        {sides.map((side, i) => (
          <label key={side}>Tỉ số {teamNames[i]}
            <input type="number" inputMode="numeric" min="0" step="1" name={side} placeholder="0" required
              disabled={saving} value={series[side]} onChange={e => setSeries({ ...series, [side]: e.target.value })} />
          </label>
        ))}
      </div>
      {first !== null && second !== null && (
        <div className={`match-winner-preview ${first === second ? "is-draw-warning" : "is-winner-confirmed"}`}
          data-testid={`${source}-result-winner-preview-${matchId}`} aria-live="polite">
          {first === second ? drawMessage : <>Xác nhận đội thắng: <strong>🏆 {first > second ? team1 : team2}</strong> ({first} - {second})</>}
        </div>
      )}
      <label className="game-score-toggle">
        <input type="checkbox" checked={includeGames} onChange={e => setIncludeGames(e.target.checked)} disabled={saving} />
        Nhập điểm từng ván
      </label>
      {includeGames && (gameCount ? (
        <table className="game-score-table">
          <caption>BO{bestOf} · {gameCount} ván đã đấu</caption>
          <thead><tr><th scope="col">Ván</th>{teamNames.map((name, i) => <th scope="col" key={i}>{name}</th>)}</tr></thead>
          <tbody>{Array.from({ length: gameCount }, (_, i) => (
            <tr key={i}><th scope="row">{i + 1}</th>
              {sides.map((side, team) => (
                <td key={side}><input type="number" inputMode="numeric" min="0" step="1" required disabled={saving}
                  aria-label={`Ván ${i + 1}, ${teamNames[team]}`} value={games[i]?.[side] ?? ""}
                  onChange={event => {
                    const value = event.target.value;
                    setGames(previous => {
                      const next = [...previous];
                      next[i] = { ...emptyFields, ...next[i], [side]: value };
                      return next;
                    });
                  }} /></td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      ) : (
        <p className="small-text">
          {bestOf > 7
            ? "Điểm từng ván chỉ hỗ trợ tối đa BO7 (tối đa 4 ván thắng)."
            : "Nhập tỉ số trận để mở các ván. Đội thắng có từ 1 đến 4 ván thắng (BO1–BO7)."}
        </p>
      ))}
      <div className="form-actions">
        <button type="submit" className="button small" disabled={saving || !canSubmit}>
          {saving ? "Đang lưu..." : "Xác nhận & Lưu kết quả"}
        </button>
        <button type="button" className="button secondary small" disabled={saving} onClick={onCancel}>Hủy</button>
      </div>
    </form>
  );
}
