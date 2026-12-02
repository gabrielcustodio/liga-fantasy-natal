import { fetchLeagueData } from "@/lib/sleeper";
import { buildStandings } from "@/lib/standings";
import { Bracket, DivisionCard, SeedsTable } from "./components";

// Página regenerada no servidor no máximo a cada 5 min (cache da Vercel)
export const revalidate = 300;

export default async function Page() {
  const data = await fetchLeagueData();
  const st = buildStandings(data);

  const updatedAt = new Date().toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });

  const status = st.regularSeasonDone
    ? "Temporada regular encerrada · seeds definitivas"
    : `Parcial após a semana ${st.lastScoredWeek} · temporada regular vai até a semana ${st.regularSeasonEnd}`;

  return (
    <main className="container">
      <header className="header">
        <div>
          <p className="eyebrow">Fantasy {st.season}</p>
          <h1>{st.leagueName}</h1>
          <p className="subtitle">Seeds e chaveamento dos playoffs</p>
        </div>
        <div className={`status ${st.regularSeasonDone ? "done" : "partial"}`}>{status}</div>
      </header>

      <section>
        <div className="section-head">
          <h2>Chaveamento</h2>
          {!st.regularSeasonDone && <span className="muted">Projeção com as seeds atuais</span>}
        </div>
        <div className="card">
          <Bracket rounds={st.bracket} />
        </div>
        {st.sleeperBracketDiffers && (
          <p className="note warn">
            O chaveamento mostrado no Sleeper está diferente deste, porque o Sleeper não usa o record dentro da divisão
            como critério de desempate.
          </p>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>Classificação geral</h2>
          <span className="muted">Linha destacada = corte dos playoffs ({st.playoffTeams} times)</span>
        </div>
        <SeedsTable seeds={st.seeds} playoffTeams={st.playoffTeams} />
      </section>

      <section>
        <div className="section-head">
          <h2>Divisões</h2>
        </div>
        <div className="divisions">
          {st.divisions.map((d) => (
            <DivisionCard key={d.id} name={d.name} teams={d.teams} />
          ))}
        </div>
      </section>

      <section className="card rules">
        <h2>Critérios de seed</h2>
        <ol>
          <li>
            <strong>Campeão de divisão</strong>: os campeões ficam com as seeds 1 a 4. As demais vagas vão para os
            melhores colocados, independente da divisão.
          </li>
          <li>
            <strong>Record</strong> (vitórias-derrotas).
          </li>
          <li>
            <strong>Record dentro da divisão</strong>: jogos das semanas {st.divisionWeeks.join(", ")}.{" "}
            {st.divisionWeeksPlayed.length < st.divisionWeeks.length && (
              <span className="muted">Já disputadas: {st.divisionWeeksPlayed.join(", ") || "nenhuma"}.</span>
            )}
          </li>
          <li>
            <strong>Pontos feitos</strong>.
          </li>
        </ol>
        <p className="muted small">
          A coluna &quot;Desempate&quot; mostra qual critério colocou o time à frente do próximo colocado com o mesmo
          record. Os mesmos critérios definem o campeão de cada divisão.
        </p>
      </section>

      <footer className="footer muted small">
        Dados da API pública do Sleeper · atualizado em {updatedAt} (atualiza a cada 5 min)
      </footer>
    </main>
  );
}
