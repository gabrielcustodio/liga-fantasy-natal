/**
 * Configuração da liga.
 * Na temporada seguinte, o Sleeper gera um novo ID de liga: troque apenas LEAGUE_ID
 * (ou defina a variável de ambiente SLEEPER_LEAGUE_ID na Vercel).
 */
export const LEAGUE_ID = process.env.SLEEPER_LEAGUE_ID ?? "1393276633204416512";

/** Nomes das divisões (a API do Sleeper só devolve o número 1..N). */
export const DIVISION_NAMES: Record<number, string> = {
  1: "Divisão 1",
  2: "Divisão 2",
  3: "Divisão 3",
  4: "Divisão 4",
};

/**
 * Semanas com confronto de divisão.
 * `null` = detectar automaticamente (semanas em que todos os jogos são entre times da mesma divisão).
 * Para fixar manualmente, use por exemplo: [1, 4, 5, 8, 13, 14]
 */
export const DIVISION_WEEKS: number[] | null = null;

/** Intervalo de atualização dos dados (segundos). A API do Sleeper já usa cache de 5 min. */
export const REVALIDATE_SECONDS = 300;
