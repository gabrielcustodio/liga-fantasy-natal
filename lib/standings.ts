import { DIVISION_NAMES, DIVISION_WEEKS } from "./config";
import { avatarUrl, type LeagueData, type SleeperMatchup } from "./sleeper";

export type Record3 = { w: number; l: number; t: number };

export type Team = {
  rosterId: number;
  division: number;
  divisionName: string;
  teamName: string;
  owner: string;
  avatar: string | null;
  record: Record3;
  divRecord: Record3;
  pointsFor: number;
  pointsAgainst: number;
};

export type Criterion = "divChampion" | "record" | "divRecord" | "points" | "tie";

export const CRITERION_LABEL: Record<Criterion, string> = {
  divChampion: "Campeão de divisão",
  record: "Record",
  divRecord: "Record na divisão",
  points: "Pontos feitos",
  tie: "Empate total",
};

export type SeededTeam = Team & {
  seed: number;
  divRank: number;
  status: "divChampion" | "wildcard" | "out";
  /** Critério que colocou o time à frente do próximo colocado do mesmo grupo (se houve desempate). */
  tiebreakOverNext: Criterion | null;
};

export type BracketSlot = { team: SeededTeam | null; points: number | null };
export type BracketMatch = {
  round: number;
  week: number;
  a: BracketSlot;
  b: BracketSlot;
  winner: SeededTeam | null;
  started: boolean;
  final: boolean;
};

export type Standings = {
  leagueName: string;
  season: string;
  currentWeek: number;
  lastScoredWeek: number;
  regularSeasonEnd: number;
  regularSeasonDone: boolean;
  playoffTeams: number;
  divisionWeeks: number[];
  divisionWeeksPlayed: number[];
  seeds: SeededTeam[];
  divisions: { id: number; name: string; teams: SeededTeam[] }[];
  bracket: BracketMatch[][];
  sleeperBracketDiffers: boolean;
};

const pct = (r: Record3) => {
  const g = r.w + r.l + r.t;
  return g === 0 ? 0 : (r.w + r.t * 0.5) / g;
};

const EPS = 1e-9;

/** Compara dois times pelos critérios 2→4. Retorna <0 se `a` fica à frente. */
export function compareTeams(a: Team, b: Team): { cmp: number; by: Criterion } {
  const rec = pct(b.record) - pct(a.record);
  if (Math.abs(rec) > EPS) return { cmp: rec, by: "record" };
  const div = pct(b.divRecord) - pct(a.divRecord);
  if (Math.abs(div) > EPS) return { cmp: div, by: "divRecord" };
  const pts = b.pointsFor - a.pointsFor;
  if (Math.abs(pts) > 0.001) return { cmp: pts, by: "points" };
  return { cmp: 0, by: "tie" };
}

const sortTeams = <T extends Team>(list: T[]) => [...list].sort((a, b) => compareTeams(a, b).cmp);

function pairsOf(week: SleeperMatchup[] | undefined) {
  const groups = new Map<number, SleeperMatchup[]>();
  for (const m of week ?? []) {
    if (m.matchup_id == null) continue;
    const g = groups.get(m.matchup_id) ?? [];
    g.push(m);
    groups.set(m.matchup_id, g);
  }
  return [...groups.values()].filter((g) => g.length === 2) as [SleeperMatchup, SleeperMatchup][];
}

const score = (m: SleeperMatchup) => m.custom_points ?? m.points ?? 0;

export function buildStandings(data: LeagueData): Standings {
  const { league, users, rosters, matchups } = data;
  const s = league.settings;
  const startWeek = s.start_week ?? 1;
  const regularSeasonEnd = s.playoff_week_start - 1;
  const lastScoredWeek = s.last_scored_leg ?? 0;
  const currentWeek = s.leg ?? lastScoredWeek + 1;
  const regularSeasonDone = lastScoredWeek >= regularSeasonEnd;

  const userById = new Map(users.map((u) => [u.user_id, u]));
  const divisionOf = new Map(rosters.map((r) => [r.roster_id, r.settings.division ?? 1]));

  // Semanas de divisão: fixas no config ou detectadas (todos os jogos intradivisão)
  const regularWeeks = Array.from({ length: regularSeasonEnd - startWeek + 1 }, (_, i) => startWeek + i);
  const divisionWeeks =
    DIVISION_WEEKS ??
    regularWeeks.filter((w) => {
      const pairs = pairsOf(matchups[w]);
      return pairs.length > 0 && pairs.every(([a, b]) => divisionOf.get(a.roster_id) === divisionOf.get(b.roster_id));
    });
  const divisionWeeksPlayed = divisionWeeks.filter((w) => w <= Math.min(lastScoredWeek, regularSeasonEnd));

  // Record dentro da divisão
  const divRecord = new Map<number, Record3>(rosters.map((r) => [r.roster_id, { w: 0, l: 0, t: 0 }]));
  for (const w of divisionWeeksPlayed) {
    for (const [a, b] of pairsOf(matchups[w])) {
      if (divisionOf.get(a.roster_id) !== divisionOf.get(b.roster_id)) continue;
      const ra = divRecord.get(a.roster_id)!;
      const rb = divRecord.get(b.roster_id)!;
      const pa = score(a);
      const pb = score(b);
      if (Math.abs(pa - pb) < 0.001) {
        ra.t++;
        rb.t++;
      } else if (pa > pb) {
        ra.w++;
        rb.l++;
      } else {
        ra.l++;
        rb.w++;
      }
    }
  }

  const teams: Team[] = rosters.map((r) => {
    const u = r.owner_id ? userById.get(r.owner_id) : undefined;
    const st = r.settings;
    const division = st.division ?? 1;
    return {
      rosterId: r.roster_id,
      division,
      divisionName: DIVISION_NAMES[division] ?? `Divisão ${division}`,
      teamName: u?.metadata?.team_name || u?.display_name || `Time ${r.roster_id}`,
      owner: u?.display_name ?? "—",
      avatar: avatarUrl(u),
      record: { w: st.wins, l: st.losses, t: st.ties },
      divRecord: divRecord.get(r.roster_id)!,
      pointsFor: st.fpts + (st.fpts_decimal ?? 0) / 100,
      pointsAgainst: (st.fpts_against ?? 0) + (st.fpts_against_decimal ?? 0) / 100,
    };
  });

  // 1) Ranking dentro de cada divisão → campeões
  const divisionIds = [...new Set(teams.map((t) => t.division))].sort((a, b) => a - b);
  const divRank = new Map<number, number>();
  const divOrder = new Map<number, Team[]>();
  for (const d of divisionIds) {
    const ordered = sortTeams(teams.filter((t) => t.division === d));
    divOrder.set(d, ordered);
    ordered.forEach((t, i) => divRank.set(t.rosterId, i + 1));
  }

  const champions = sortTeams(divisionIds.map((d) => divOrder.get(d)![0]));
  const others = sortTeams(teams.filter((t) => divRank.get(t.rosterId) !== 1));
  const playoffTeams = s.playoff_teams;
  const wildcardsCount = Math.max(0, playoffTeams - champions.length);

  const withTiebreak = (list: Team[], i: number): Criterion | null => {
    const next = list[i + 1];
    if (!next) return null;
    const { by } = compareTeams(list[i], next);
    return by === "record" ? null : by;
  };

  const seeds: SeededTeam[] = [
    ...champions.map((t, i) => ({
      ...t,
      seed: i + 1,
      divRank: 1,
      status: "divChampion" as const,
      tiebreakOverNext: withTiebreak(champions, i),
    })),
    ...others.map((t, i) => ({
      ...t,
      seed: champions.length + i + 1,
      divRank: divRank.get(t.rosterId)!,
      status: i < wildcardsCount ? ("wildcard" as const) : ("out" as const),
      tiebreakOverNext: withTiebreak(others, i),
    })),
  ];
  const seedByRoster = new Map(seeds.map((t) => [t.rosterId, t]));

  const divisions = divisionIds.map((d) => {
    const ordered = divOrder.get(d)!;
    return {
      id: d,
      name: DIVISION_NAMES[d] ?? `Divisão ${d}`,
      teams: ordered.map((t, i) => ({
        ...seedByRoster.get(t.rosterId)!,
        tiebreakOverNext: withTiebreak(ordered, i),
      })),
    };
  });

  // Chaveamento (8 times, 1 semana por rodada): 1x8, 4x5 | 3x6, 2x7
  const bySeed = (n: number) => seeds[n - 1] ?? null;
  const pointsIn = (week: number, team: SeededTeam | null) => {
    if (!team || week > currentWeek) return null;
    const m = matchups[week]?.find((x) => x.roster_id === team.rosterId);
    return m ? score(m) : null;
  };
  const makeMatch = (round: number, a: SeededTeam | null, b: SeededTeam | null): BracketMatch => {
    const week = s.playoff_week_start + round - 1;
    const pa = pointsIn(week, a);
    const pb = pointsIn(week, b);
    const final = week <= lastScoredWeek && a != null && b != null;
    let winner: SeededTeam | null = null;
    if (final && pa != null && pb != null) {
      winner = pa > pb ? a : pb > pa ? b : a!.seed < b!.seed ? a : b;
    }
    return { round, week, a: { team: a, points: pa }, b: { team: b, points: pb }, winner, started: week <= currentWeek, final };
  };

  const r1Seeds: [number, number][] = [
    [1, 8],
    [4, 5],
    [3, 6],
    [2, 7],
  ];
  const r1 = r1Seeds.map(([x, y]) => makeMatch(1, bySeed(x), bySeed(y)));
  const r2 = [makeMatch(2, r1[0].winner, r1[1].winner), makeMatch(2, r1[2].winner, r1[3].winner)];
  const r3 = [makeMatch(3, r2[0].winner, r2[1].winner)];

  // Aviso se o chaveamento do Sleeper (que não usa record de divisão) divergir
  const key = (a: number | null, b: number | null) => [a, b].sort().join("-");
  const ours = new Set(r1Seeds.map(([x, y]) => key(bySeed(x)?.rosterId ?? null, bySeed(y)?.rosterId ?? null)));
  const sleeperR1 = data.winnersBracket.filter((m) => m.r === 1 && m.t1 != null && m.t2 != null);
  const sleeperBracketDiffers = sleeperR1.length > 0 && sleeperR1.some((m) => !ours.has(key(m.t1, m.t2)));

  return {
    leagueName: league.name,
    season: league.season,
    currentWeek,
    lastScoredWeek,
    regularSeasonEnd,
    regularSeasonDone,
    playoffTeams,
    divisionWeeks,
    divisionWeeksPlayed,
    seeds,
    divisions,
    bracket: [r1, r2, r3],
    sleeperBracketDiffers,
  };
}

export const fmtRecord = (r: Record3) => (r.t ? `${r.w}-${r.l}-${r.t}` : `${r.w}-${r.l}`);
export const fmtPts = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
