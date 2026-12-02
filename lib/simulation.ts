import type { LeagueData, SleeperMatchup } from "./sleeper";
import type { Standings } from "./standings";

/**
 * Probabilidades de classificação.
 *
 * 1) Monte Carlo: simula as semanas restantes da temporada regular sorteando o placar de cada
 *    time a partir da média/desvio-padrão dos pontos já feitos, e aplica as regras de seed.
 * 2) Exato: enumera todos os resultados possíveis (vitória/derrota) dos jogos restantes para
 *    marcar "Classificado" / "Eliminado" com certeza matemática. Como os pontos futuros são
 *    desconhecidos, empates em record + record de divisão contam contra o time (classificado)
 *    ou a favor dele (eliminado).
 */

export type TeamOdds = {
  playoffPct: number;
  divisionPct: number;
  /** seedPct[s-1] = probabilidade de terminar com a seed s */
  seedPct: number[];
  clinched: boolean;
  eliminated: boolean;
};

const SIMULATIONS = 10_000;
const MAX_EXACT_GAMES = 18;

type Game = { a: number; b: number; division: boolean };

type TeamState = {
  idx: number;
  division: number;
  wins: number; // vitórias + 0,5 por empate
  games: number;
  divWins: number;
  divGames: number;
  pf: number;
  mean: number;
  sd: number;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number) {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

const score = (m: SleeperMatchup) => m.custom_points ?? m.points ?? 0;

function pairsOf(week: SleeperMatchup[] | undefined) {
  const groups = new Map<number, SleeperMatchup[]>();
  for (const m of week ?? []) {
    if (m.matchup_id == null) continue;
    groups.set(m.matchup_id, [...(groups.get(m.matchup_id) ?? []), m]);
  }
  return [...groups.values()].filter((g) => g.length === 2) as [SleeperMatchup, SleeperMatchup][];
}

/** Ordena índices de times pelas regras 2→4 (record, record de divisão, pontos). */
function rankKey(wins: number, games: number, divWins: number, divGames: number, pf: number) {
  return [games ? wins / games : 0, divGames ? divWins / divGames : 0, pf] as const;
}

function compareKeys(a: readonly number[], b: readonly number[]) {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 1e-9) return b[i] - a[i];
  }
  return 0;
}

export function computeOdds(data: LeagueData, st: Standings): Map<number, TeamOdds> {
  const teams: TeamState[] = st.seeds.map((t, idx) => ({
    idx,
    division: t.division,
    wins: t.record.w + t.record.t * 0.5,
    games: t.record.w + t.record.l + t.record.t,
    divWins: t.divRecord.w + t.divRecord.t * 0.5,
    divGames: t.divRecord.w + t.divRecord.l + t.divRecord.t,
    pf: t.pointsFor,
    mean: 0,
    sd: 0,
  }));
  const idxByRoster = new Map(st.seeds.map((t, i) => [t.rosterId, i]));
  const n = teams.length;
  const divisionIds = [...new Set(teams.map((t) => t.division))];
  const playoffTeams = st.playoffTeams;
  const wildcards = playoffTeams - divisionIds.length;

  // Média e desvio-padrão dos pontos por time nas semanas já pontuadas
  const lastRegular = Math.min(st.lastScoredWeek, st.regularSeasonEnd);
  const history: number[][] = teams.map(() => []);
  for (let w = 1; w <= lastRegular; w++) {
    for (const m of data.matchups[w] ?? []) {
      const i = idxByRoster.get(m.roster_id);
      if (i != null) history[i].push(score(m));
    }
  }
  const allScores = history.flat();
  const leagueMean = allScores.reduce((s, x) => s + x, 0) / Math.max(1, allScores.length);
  for (const t of teams) {
    const h = history[t.idx];
    const mean = h.length ? h.reduce((s, x) => s + x, 0) / h.length : leagueMean;
    const variance = h.length > 1 ? h.reduce((s, x) => s + (x - mean) ** 2, 0) / (h.length - 1) : 400;
    t.mean = mean;
    t.sd = Math.max(8, Math.sqrt(variance));
  }

  // Jogos restantes da temporada regular
  const divWeeks = new Set(st.divisionWeeks);
  const remaining: Game[] = [];
  for (let w = lastRegular + 1; w <= st.regularSeasonEnd; w++) {
    for (const [x, y] of pairsOf(data.matchups[w])) {
      const a = idxByRoster.get(x.roster_id);
      const b = idxByRoster.get(y.roster_id);
      if (a == null || b == null) continue;
      remaining.push({ a, b, division: divWeeks.has(w) && teams[a].division === teams[b].division });
    }
  }

  const result = new Map<number, TeamOdds>();

  // Temporada regular encerrada: resultado definido
  if (remaining.length === 0) {
    st.seeds.forEach((t, i) => {
      const seedPct = Array(n).fill(0);
      seedPct[i] = 1;
      const inPlayoffs = t.status !== "out";
      result.set(t.rosterId, {
        playoffPct: inPlayoffs ? 1 : 0,
        divisionPct: t.status === "divChampion" ? 1 : 0,
        seedPct,
        clinched: inPlayoffs,
        eliminated: !inPlayoffs,
      });
    });
    return result;
  }

  // ---------- Monte Carlo ----------
  const rand = mulberry32(Number(BigInt(data.league.league_id) % 2147483647n) + st.lastScoredWeek);
  const playoffCount = Array(n).fill(0);
  const divCount = Array(n).fill(0);
  const seedCount: number[][] = teams.map(() => Array(n).fill(0));

  const wins = new Float64Array(n);
  const games = new Float64Array(n);
  const divWins = new Float64Array(n);
  const divGames = new Float64Array(n);
  const pf = new Float64Array(n);

  for (let sim = 0; sim < SIMULATIONS; sim++) {
    for (const t of teams) {
      wins[t.idx] = t.wins;
      games[t.idx] = t.games;
      divWins[t.idx] = t.divWins;
      divGames[t.idx] = t.divGames;
      pf[t.idx] = t.pf;
    }
    for (const g of remaining) {
      const sa = Math.max(0, teams[g.a].mean + teams[g.a].sd * gaussian(rand));
      const sb = Math.max(0, teams[g.b].mean + teams[g.b].sd * gaussian(rand));
      pf[g.a] += sa;
      pf[g.b] += sb;
      games[g.a]++;
      games[g.b]++;
      const winner = sa >= sb ? g.a : g.b;
      wins[winner]++;
      if (g.division) {
        divGames[g.a]++;
        divGames[g.b]++;
        divWins[winner]++;
      }
    }

    const keys = teams.map((t) => rankKey(wins[t.idx], games[t.idx], divWins[t.idx], divGames[t.idx], pf[t.idx]));
    const order = teams.map((t) => t.idx).sort((a, b) => compareKeys(keys[a], keys[b]));
    const champions = divisionIds.map((d) => order.find((i) => teams[i].division === d)!);
    const champSet = new Set(champions);
    const seeded = [
      ...champions.sort((a, b) => compareKeys(keys[a], keys[b])),
      ...order.filter((i) => !champSet.has(i)),
    ];
    seeded.forEach((teamIdx, pos) => {
      seedCount[teamIdx][pos]++;
      if (pos < playoffTeams) playoffCount[teamIdx]++;
    });
    for (const c of champions) divCount[c]++;
  }

  // ---------- Classificado / eliminado (exato) ----------
  const clinched = Array(n).fill(remaining.length <= MAX_EXACT_GAMES);
  const eliminated = Array(n).fill(remaining.length <= MAX_EXACT_GAMES);

  if (remaining.length <= MAX_EXACT_GAMES) {
    const total = 1 << remaining.length;
    for (let mask = 0; mask < total; mask++) {
      for (const t of teams) {
        wins[t.idx] = t.wins;
        games[t.idx] = t.games;
        divWins[t.idx] = t.divWins;
        divGames[t.idx] = t.divGames;
      }
      remaining.forEach((g, bit) => {
        const winner = mask & (1 << bit) ? g.a : g.b;
        games[g.a]++;
        games[g.b]++;
        wins[winner]++;
        if (g.division) {
          divGames[g.a]++;
          divGames[g.b]++;
          divWins[winner]++;
        }
      });
      const keys = teams.map((t) => rankKey(wins[t.idx], games[t.idx], divWins[t.idx], divGames[t.idx], 0));

      for (const t of teams) {
        if (!clinched[t.idx] && !eliminated[t.idx]) continue;
        // por divisão: quantos times ficam "≥" (pessimista) e ">" (otimista) em relação a t
        let aheadPess = 0;
        let aheadOpt = 0;
        let ownGe = 0;
        let ownGt = 0;
        for (const d of divisionIds) {
          let ge = 0;
          let gt = 0;
          for (const o of teams) {
            if (o.idx === t.idx || o.division !== d) continue;
            const c = compareKeys(keys[o.idx], keys[t.idx]);
            if (c <= 0) ge++;
            if (c < 0) gt++;
          }
          if (d === t.division) {
            ownGe = ge;
            ownGt = gt;
          }
          // o campeão da divisão sempre está entre os que ficam à frente (se houver algum)
          aheadPess += Math.max(0, ge - 1);
          aheadOpt += Math.max(0, gt - 1);
        }
        const inWorstCase = ownGe === 0 || aheadPess < wildcards;
        const inBestCase = ownGt === 0 || aheadOpt < wildcards;
        if (!inWorstCase) clinched[t.idx] = false;
        if (inBestCase) eliminated[t.idx] = false;
      }
    }
  }

  st.seeds.forEach((t, i) => {
    result.set(t.rosterId, {
      playoffPct: clinched[i] ? 1 : eliminated[i] ? 0 : playoffCount[i] / SIMULATIONS,
      divisionPct: divCount[i] / SIMULATIONS,
      seedPct: seedCount[i].map((c) => c / SIMULATIONS),
      clinched: clinched[i],
      eliminated: eliminated[i],
    });
  });
  return result;
}

/** Formata probabilidade sem mostrar 0%/100% quando não há certeza matemática. */
export function fmtPct(p: number, certain: boolean) {
  if (certain) return `${Math.round(p * 100)}%`;
  if (p > 0.995) return ">99%";
  if (p < 0.005) return "<1%";
  return `${Math.round(p * 100)}%`;
}
