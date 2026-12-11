# Motor de porções, medidas caseiras e equivalentes

Implementação real (Cloudflare Worker + SQLite no Durable Object, JavaScript puro):

| Peça | Arquivo |
|---|---|
| Funções puras de cálculo e troca | `public/clinica/portal/motor-porcoes.js` |
| Base de alimentos → formato do motor, grupos de equivalência, importação | `public/clinica/portal/tabelas.js` (`paraMotor`, `gruposMotor`, `interpretarAlimentos`) |
| Composição TACO 4ª ed. | `public/clinica/portal/taco.js` e `taco-extra.js` (categoria, kJ, saturadas, trans) |
| Tela do plano (trocar, multiplicador, totais) | `public/clinica/portal/nutri.js` (`edPlano`) |
| Dados de exemplo | `clinica-corpus/dados/exemplo-equivalentes.json` (gerado por `ferramentas/gerar-exemplo-equivalentes.mjs`) |
| Testes unitários | `node --test clinica-corpus/testes/motor.test.mjs` |

No banco atual, alimentos próprios, medidas caseiras e tabelas de equivalentes ficam em `nutrition_items` (tipos `alimento`, `medida`, `equivalentes`, JSON em `data`), e o plano guarda os itens, a cópia da tabela usada (`eqTab`) e o `historico` das trocas no JSON do próprio plano. O SQL abaixo é a **referência para uma futura migração** para PostgreSQL/Supabase; não está em uso hoje.

## Regras do cálculo

- Valores de cada alimento valem para `base_gramas` (100 g ou a porção do rótulo). Item = `nutriente × gramas ÷ base_gramas`.
- Quantidade: gramas/mL direto, ou `porções × gramas da medida caseira` (multiplicador 0,5×, 1×, 1,5×, 2× ou qualquer número).
- Valores especiais: `Tr` (traço) e `NS` (não significativo) somam 0; `NA` (não disponível), vazio ou texto inválido ficam fora da soma e o total marca o nutriente como **parcial**. Nunca há `NaN`.
- kJ ausente é calculado: `kcal × 4,184`.
- Equivalência: cada item do grupo é 1 porção (gramas ajustadas para a energia da porção). Porções do item atual = `gramas atuais ÷ gramas do item na lista` (ou `kcal ÷ kcal do grupo`). A opção sai com `gramas da lista × porções`. Alimento da lista sem composição nas tabelas usa o valor de 1 porção do grupo, marcado como estimado.
- Toda troca grava no plano: quando, quem, refeição, de (nome, g, kcal) e para (nome, g, kcal). O paciente não vê o histórico.

## SQL de referência (PostgreSQL / Supabase)

```sql
create type valor_flag as enum ('Tr', 'NS', 'NA');
create type categoria_composicao as enum ('natural', 'preparacao', 'refeicao', 'bebida', 'lanche', 'sobremesa', 'industrializado');

create table fontes (
  id serial primary key,
  nome text not null,              -- ex.: 'TACO 4ª ed. (NEPA/UNICAMP, 2011)', 'Rótulo', 'Tabela própria'
  licenca text                     -- ex.: 'pública', 'uso interno do profissional'
);

create table alimentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  fonte_id int references fontes(id),
  codigo_fonte text,               -- ex.: número TACO
  categoria categoria_composicao not null default 'natural',
  unidade text not null default 'g' check (unidade in ('g', 'mL')),
  base_gramas numeric(8,2) not null default 100 check (base_gramas > 0),
  profissional_id uuid,            -- null = tabela da clínica; preenchido = alimento próprio
  criado_em timestamptz not null default now()
);

-- um registro por nutriente: valor numérico OU flag (nunca os dois vazios por engano)
create table alimento_nutrientes (
  alimento_id uuid references alimentos(id) on delete cascade,
  nutriente text not null check (nutriente in ('kcal','kj','cho','ptn','lip','sat','trans','col','fib','na','ca','fe','k','mg','zn','vitc','vita')),
  valor numeric(12,3),
  flag valor_flag,
  primary key (alimento_id, nutriente),
  check ((flag is null and valor is not null) or (flag in ('Tr','NS') and coalesce(valor, 0) = 0) or (flag = 'NA' and valor is null))
);

create table medidas_caseiras (
  id uuid primary key default gen_random_uuid(),
  alimento_id uuid references alimentos(id) on delete cascade,
  nome text not null,              -- 'colher de sopa rasa', 'unidade média', 'fatia pequena'
  gramas numeric(8,2) not null check (gramas > 0),
  profissional_id uuid
);

create table grupos_equivalencia (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  kcal numeric(8,2), cho numeric(8,2), ptn numeric(8,2), lip numeric(8,2),   -- 1 porção
  profissional_id uuid,
  fonte_id int references fontes(id)
);

create table grupo_itens (
  grupo_id uuid references grupos_equivalencia(id) on delete cascade,
  alimento_id uuid references alimentos(id),
  nome text not null,              -- mantém o nome mesmo sem composição cadastrada
  medida text,
  gramas numeric(8,2) not null check (gramas > 0),   -- 1 porção do grupo
  referencia boolean not null default false,
  primary key (grupo_id, nome)
);
create unique index um_referencia_por_grupo on grupo_itens(grupo_id) where referencia;

create table planos (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null, profissional_id uuid not null,
  data date not null, liberado boolean not null default false
);
create table plano_refeicoes (
  id uuid primary key default gen_random_uuid(),
  plano_id uuid references planos(id) on delete cascade,
  nome text not null, hora time, ordem int not null
);
create table plano_itens (
  id uuid primary key default gen_random_uuid(),
  refeicao_id uuid references plano_refeicoes(id) on delete cascade,
  alimento_id uuid references alimentos(id),
  nome text not null,
  gramas numeric(8,2) not null check (gramas >= 0),
  medida_id uuid references medidas_caseiras(id),
  porcoes numeric(6,2),
  nutrientes_100g jsonb            -- cópia de segurança dos valores usados
);
create table plano_trocas (
  id bigserial primary key,
  plano_id uuid references planos(id) on delete cascade,
  refeicao text, de_nome text, de_gramas numeric, de_kcal numeric,
  para_nome text, para_gramas numeric, para_kcal numeric,
  autor_id uuid, quando timestamptz not null default now()
);
-- No Supabase: ativar RLS em todas as tabelas; o profissional lê/escreve só as linhas dele e dos pacientes vinculados.
```

## Tipos (TypeScript)

```ts
export type Flag = "Tr" | "NS" | "NA";
export type ValorTabela = number | Flag | null;
export type Nutriente = "kcal" | "kj" | "cho" | "ptn" | "lip" | "sat" | "trans" | "col" | "fib" | "na" | "ca" | "fe" | "k" | "mg" | "zn" | "vitc" | "vita";
export type Categoria = "natural" | "preparacao" | "refeicao" | "bebida" | "lanche" | "sobremesa" | "industrializado";

export interface MedidaCaseira { nome: string; gramas: number }
export interface Alimento {
  id: string; nome: string; categoria: Categoria; grupoEq?: string | null; unidade?: "g" | "mL";
  base: { gramas: number };
  nut: Partial<Record<Nutriente, ValorTabela>>;
  medidas: MedidaCaseira[];
}
export interface Quantidade { gramas?: number | string; porcoes?: number | string; medida?: string | number }
export interface Resultado { gramas: number; valores: Record<Nutriente, number>; faltando: Nutriente[]; especiais: Partial<Record<Nutriente, Flag>> }
export interface Total { valores: Record<Nutriente, number>; incompletos: Nutriente[] }

export interface ItemGrupo { alimentoId: string | null; nome: string; medida?: string; gramas: number; ref?: boolean }
export interface GrupoEquivalencia { id: string; nome: string; kcal: number | null; cho?: number | null; ptn?: number | null; lip?: number | null; referencia: ItemGrupo | null; itens: ItemGrupo[] }

export interface ItemPlano { aid: string | null; nome: string; g: number; med?: string; b?: Partial<Record<"kcal" | "cho" | "ptn" | "lip" | "fib", number>>; trocadoDe?: string }
export interface Refeicao { nome: string; hora?: string; itens: ItemPlano[] }
export interface Troca { quando: string; autor: string | null; refeicao: string; de: { nome: string; g: number; med: string; kcal: number }; para: { nome: string; g: number; med: string; kcal: number } }
export interface Plano { refeicoes: Refeicao[]; historico?: Troca[] }

export interface OpcaoTroca { alimentoId: string | null; nome: string; medida: string; gramas: number; porcoes: number; valores: Record<Nutriente, number>; faltando: Nutriente[]; difKcal: number; estimado: boolean }
// Funções (motor-porcoes.js):
// lerValor(v): { n: number | null; flag: Flag | null }
// gramasDe(alimento, qtd): number
// calcularItem(alimento, qtd): Resultado
// somar(resultados): Total
// totaisRefeicao(refeicao, achar): Total
// totaisDia(plano, achar): { porRefeicao: Total[]; dia: Total }
// opcoesTroca(item, grupos, achar): { grupo: GrupoEquivalencia | null; porcoes: number; atual: {...}; opcoes: OpcaoTroca[] }
// trocarItem(plano, ri, ii, opcao, { quando?, autor?, achar }): Plano   // novo objeto, com historico
```

## Componentes da tela (mapa)

O portal não usa React; os componentes são funções que montam o DOM com o mesmo visual (azul da logo, cartões, chips):

| Componente pedido | Onde está |
|---|---|
| Buscar alimento | `buscaAlimento` (busca por várias palavras, mostra fonte e nº de medidas) |
| Adicionar à refeição | escolha na busca → linha da refeição |
| Ajustar porção/gramas | quantidade × medida caseira, chips ½× 1× 1½× 2×, gramas manuais, balança |
| Substituir por equivalente | botão ⇄ na linha → janela com opções do grupo já ajustadas |
| Resumo por refeição e do dia | selo de kcal + "C · P · G" em cada refeição, painel do dia, "Outros nutrientes do dia" |
| Histórico de trocas | bloco no fim do plano e no PDF do profissional |

No celular, a linha do alimento quebra em duas (medida em cima, gramas embaixo), a janela de troca vira lista de cartões com botão largo, e a grade de equivalentes rola na horizontal com a coluna da refeição fixa.

## Checklist de validação

1. Tabelas de alimentos › buscar "arroz cozido" › abrir "Arroz, tipo 1, cozido": ver kcal, kJ, saturadas, trans ("–" quando a TACO não traz) e categoria.
2. Cadastrar um alimento próprio com "Valores por" = 30 g, fibra = "Tr" e colesterol = "NA": salvar e reabrir. Os valores aparecem convertidos para 100 g e o Tr fica marcado.
3. Importar a planilha modelo de alimentos (Tabelas › Importar planilha) e conferir a prévia.
4. Paciente › Plano alimentar › Por alimentos: adicionar "Arroz, tipo 1, cozido", escolher a medida, tocar 2×: os gramas dobram e o selo da refeição soma kcal e C · P · G.
5. Tocar ⇄ no arroz: aparecem pão, batata-doce etc. com gramas ajustadas e diferença de kcal. Trocar: a refeição e o dia recalculam e surge o "Histórico de trocas".
6. Abrir "Outros nutrientes do dia": sódio/colesterol com aviso "parcial" quando algum alimento não tem o dado. Nenhum campo mostra NaN.
7. Salvar, reabrir e imprimir: o histórico aparece no PDF do profissional e não na área do paciente.
8. Rodar `node --test clinica-corpus/testes/motor.test.mjs` (7 testes).
