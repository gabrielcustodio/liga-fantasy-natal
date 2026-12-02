# Fantasy Seeds · NFL Natal Redraft

Página com a classificação, os critérios de seed e o chaveamento dos playoffs da liga no Sleeper.
Os dados vêm da [API pública do Sleeper](https://docs.sleeper.com/), sem banco de dados.

## Regras de seed

1. Campeão de divisão (seeds 1–4); as demais vagas vão para os melhores colocados, independente da divisão
2. Record (vitórias-derrotas)
3. Record dentro da divisão (calculado a partir dos confrontos das semanas de divisão)
4. Pontos feitos

As mesmas regras 2→4 definem o campeão de cada divisão. Quartas: 1×8, 4×5, 3×6, 2×7.

## Estrutura

```
app/page.tsx         página (Server Component, revalida a cada 5 min)
app/components.tsx   tabela, cards de divisão e chaveamento
lib/sleeper.ts       chamadas à API do Sleeper
lib/standings.ts     cálculo de record de divisão, seeds e chaveamento
lib/simulation.ts    probabilidades (Monte Carlo) e classificado/eliminado (enumeração exata)
lib/config.ts        ID da liga, nomes das divisões, semanas de divisão
```

## Configuração

- **ID da liga**: `lib/config.ts` ou variável de ambiente `SLEEPER_LEAGUE_ID` (o Sleeper gera um novo ID a cada temporada).
- **Nomes das divisões**: `DIVISION_NAMES` em `lib/config.ts`.
- **Semanas de divisão**: detectadas automaticamente; para fixar, preencha `DIVISION_WEEKS`.

## Rodar localmente

```bash
npm install
npm run dev
```

## Deploy

Importe o repositório na Vercel (framework Next.js detectado automaticamente). Nenhuma variável de ambiente é obrigatória.
