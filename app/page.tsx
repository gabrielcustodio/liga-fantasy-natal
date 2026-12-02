import { fetchLeagueData } from "@/lib/sleeper";
import { computeOdds } from "@/lib/simulation";
import { buildStandings } from "@/lib/standings";
import { Bracket, DivisionCard, SeedsTable } from "./components";

// Página regenerada no servidor no máximo a cada 5 min (cache da Vercel)
export const revalidate = 300;

export default async function Page() {
  const data = await fetchLeagueData();
  const st = buildStandings(data);
  const odds = computeOdds(data, st);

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
        <SeedsTable seeds={st.seeds} playoffTeams={st.playoffTeams} odds={odds} />
      </section>

      <section>
        <div className="section-head">
          <h2>Divisões</h2>
        </div>
        <div className="divisions">
          {st.divisions.map((d) => (
            <DivisionCard key={d.id} name={d.name} teams={d.teams} odds={odds} />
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

      {!st.regularSeasonDone && (
        <section className="card rules">
          <h2>Como as probabilidades são calculadas</h2>
          <p className="small">
            As semanas restantes da temporada regular são simuladas 10 mil vezes. O placar de cada time é sorteado a
            partir da média e da variação dos pontos que ele fez na temporada, e em cada simulação são aplicados os
            critérios de seed acima. Passe o mouse sobre a % de playoffs para ver a distribuição de seeds.
          </p>
          <p className="small">
            <span className="clinch clinch-in">Classificado</span> e <span className="clinch clinch-out">Eliminado</span>{" "}
            são certezas matemáticas: todas as combinações possíveis de resultados dos jogos restantes foram verificadas,
            considerando o pior (ou o melhor) caso no desempate por pontos.
          </p>
          <p className="muted small">
            O modelo não considera lesões, bye weeks ou projeções de jogadores; a semana em andamento é simulada inteira.
          </p>
        </section>
      )}

      <footer className="footer muted small">
        Dados da API pública do Sleeper · atualizado em {updatedAt} (atualiza a cada 5 min)
      </footer>
    </main>
  );
}
