import {
  CRITERION_LABEL,
  fmtPts,
  fmtRecord,
  type BracketMatch,
  type BracketSlot,
  type SeededTeam,
} from "@/lib/standings";

export function Avatar({ src, name, size = 28 }: { src: string | null; name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return src ? (
    <img className="avatar" src={src} alt="" width={size} height={size} loading="lazy" />
  ) : (
    <span className="avatar avatar-fallback" style={{ width: size, height: size }}>
      {initials}
    </span>
  );
}

export function TeamCell({ team }: { team: SeededTeam }) {
  const showOwner = team.owner !== team.teamName;
  return (
    <div className="team-cell">
      <Avatar src={team.avatar} name={team.teamName} />
      <div className="team-names">
        <span className="team-name">{team.teamName}</span>
        {showOwner && <span className="team-owner">@{team.owner}</span>}
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<SeededTeam["status"], string> = {
  divChampion: "Campeão de divisão",
  wildcard: "Wild card",
  out: "Fora",
};

export function StatusBadge({ status }: { status: SeededTeam["status"] }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function TiebreakTag({ team }: { team: SeededTeam }) {
  if (!team.tiebreakOverNext) return <span className="muted">—</span>;
  return <span className="tiebreak">{CRITERION_LABEL[team.tiebreakOverNext]}</span>;
}

export function SeedsTable({ seeds, playoffTeams }: { seeds: SeededTeam[]; playoffTeams: number }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th className="num">Seed</th>
            <th>Time</th>
            <th>Divisão</th>
            <th>Situação</th>
            <th className="num" title="Critério 2">Record</th>
            <th className="num" title="Critério 3">Record div.</th>
            <th className="num" title="Critério 4">Pontos feitos</th>
            <th className="num">Pontos sofridos</th>
            <th title="Critério que colocou o time à frente do próximo do mesmo grupo">Desempate</th>
          </tr>
        </thead>
        <tbody>
          {seeds.map((t) => (
            <tr key={t.rosterId} className={`row-${t.status} ${t.seed === playoffTeams ? "cutline" : ""}`}>
              <td className="num seed">{t.seed}</td>
              <td>
                <TeamCell team={t} />
              </td>
              <td className="nowrap">{t.divisionName}</td>
              <td>
                <StatusBadge status={t.status} />
              </td>
              <td className="num strong">{fmtRecord(t.record)}</td>
              <td className="num">{fmtRecord(t.divRecord)}</td>
              <td className="num">{fmtPts(t.pointsFor)}</td>
              <td className="num muted">{fmtPts(t.pointsAgainst)}</td>
              <td>
                <TiebreakTag team={t} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DivisionCard({ name, teams }: { name: string; teams: SeededTeam[] }) {
  return (
    <div className="card division">
      <h3>{name}</h3>
      <table className="table compact">
        <thead>
          <tr>
            <th className="num">#</th>
            <th>Time</th>
            <th className="num">Rec.</th>
            <th className="num">Div.</th>
            <th className="num">PF</th>
            <th className="num">Seed</th>
          </tr>
        </thead>
        <tbody>
          {teams.map((t, i) => (
            <tr key={t.rosterId} className={i === 0 ? "row-divChampion" : ""}>
              <td className="num">{i + 1}</td>
              <td>
                <TeamCell team={t} />
                {t.tiebreakOverNext && <div className="tiebreak small">desempate: {CRITERION_LABEL[t.tiebreakOverNext]}</div>}
              </td>
              <td className="num strong">{fmtRecord(t.record)}</td>
              <td className="num">{fmtRecord(t.divRecord)}</td>
              <td className="num">{fmtPts(t.pointsFor)}</td>
              <td className="num">
                <span className={`seed-pill seed-${t.status}`}>{t.seed}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Slot({ slot, match }: { slot: BracketSlot; match: BracketMatch }) {
  const t = slot.team;
  const isWinner = match.winner && t && match.winner.rosterId === t.rosterId;
  const isLoser = match.winner && t && match.winner.rosterId !== t.rosterId;
  return (
    <div className={`slot ${isWinner ? "won" : ""} ${isLoser ? "lost" : ""}`}>
      {t ? (
        <>
          <span className="slot-seed">{t.seed}</span>
          <Avatar src={t.avatar} name={t.teamName} size={24} />
          <span className="slot-name">{t.teamName}</span>
          <span className="slot-pts">{slot.points != null ? fmtPts(slot.points) : "–"}</span>
        </>
      ) : (
        <span className="slot-tbd">A definir</span>
      )}
    </div>
  );
}

const ROUND_NAMES = ["Quartas", "Semifinal", "Final"];

export function Bracket({ rounds }: { rounds: BracketMatch[][] }) {
  return (
    <div className="bracket">
      {rounds.map((matches, i) => (
        <div key={i} className={`bracket-round round-${i + 1}`}>
          <div className="round-title">
            {i === 2 ? "🏆 " : ""}
            {ROUND_NAMES[i]} <span className="muted">· semana {matches[0].week}</span>
          </div>
          <div className="round-matches">
            {matches.map((m, j) => (
              <div key={j} className={`match ${m.started && !m.final ? "live" : ""}`}>
                <Slot slot={m.a} match={m} />
                <Slot slot={m.b} match={m} />
                {m.started && !m.final && m.a.team && m.b.team && <div className="live-tag">ao vivo</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
