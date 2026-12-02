import { LEAGUE_ID, REVALIDATE_SECONDS } from "./config";

const BASE = "https://api.sleeper.app/v1";

export type SleeperLeague = {
  league_id: string;
  name: string;
  season: string;
  status: string;
  avatar: string | null;
  total_rosters: number;
  settings: {
    divisions?: number;
    playoff_teams: number;
    playoff_week_start: number;
    last_scored_leg?: number;
    leg?: number;
    start_week?: number;
  };
};

export type SleeperUser = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  metadata?: { team_name?: string; avatar?: string } | null;
};

export type SleeperRoster = {
  roster_id: number;
  owner_id: string | null;
  settings: {
    division?: number;
    wins: number;
    losses: number;
    ties: number;
    fpts: number;
    fpts_decimal?: number;
    fpts_against?: number;
    fpts_against_decimal?: number;
  };
};

export type SleeperMatchup = {
  roster_id: number;
  matchup_id: number | null;
  points: number;
  custom_points?: number | null;
};

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { next: { revalidate: REVALIDATE_SECONDS } });
  if (!res.ok) throw new Error(`Sleeper API ${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export type LeagueData = {
  league: SleeperLeague;
  users: SleeperUser[];
  rosters: SleeperRoster[];
  /** matchups[week] = confrontos da semana */
  matchups: Record<number, SleeperMatchup[]>;
  winnersBracket: SleeperBracketMatch[];
};

export type SleeperBracketMatch = {
  r: number;
  m: number;
  t1: number | null;
  t2: number | null;
  w: number | null;
  l: number | null;
  p?: number;
};

export async function fetchLeagueData(leagueId: string = LEAGUE_ID): Promise<LeagueData> {
  const [league, users, rosters, winnersBracket] = await Promise.all([
    get<SleeperLeague>(`/league/${leagueId}`),
    get<SleeperUser[]>(`/league/${leagueId}/users`),
    get<SleeperRoster[]>(`/league/${leagueId}/rosters`),
    get<SleeperBracketMatch[]>(`/league/${leagueId}/winners_bracket`).catch(() => []),
  ]);

  // Temporada regular + 3 rodadas de playoff (1 semana por rodada)
  const startWeek = league.settings.start_week ?? 1;
  const lastWeek = league.settings.playoff_week_start + 2;
  const weeks = Array.from({ length: lastWeek - startWeek + 1 }, (_, i) => startWeek + i);

  const results = await Promise.all(
    weeks.map((w) => get<SleeperMatchup[]>(`/league/${leagueId}/matchups/${w}`).catch(() => [])),
  );

  const matchups: Record<number, SleeperMatchup[]> = {};
  weeks.forEach((w, i) => (matchups[w] = results[i] ?? []));

  return { league, users, rosters, matchups, winnersBracket: winnersBracket ?? [] };
}

export function avatarUrl(user?: SleeperUser): string | null {
  if (!user) return null;
  if (user.metadata?.avatar) return user.metadata.avatar;
  if (user.avatar) return `https://sleepercdn.com/avatars/thumbs/${user.avatar}`;
  return null;
}
