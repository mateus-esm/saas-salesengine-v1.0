# Sprint 19 · Rebrand Rev 2 — plano de execução

Fonte: `SV01 Rev - IDV/Rev 2 - IDV/Rev 2 - Conceito e uso.md` (IDV) >
`REV_BRAND_AND_PRODUCT_CONCEPT.md` (filosofia). Ativos oficiais em
`Rev 2/Arquivos da marca`.

**Regra-mãe:** o produto é **Rev** (wordmark `rev`, minúsculo, sempre desenhado).
A Solo Ventures é a empresa-mãe e assina "powered by Solo Ventures". Quem fatura
e emite nota continua sendo a Solo Ventures (`BRAND.company`).

## Decisões

| Tema | Antes | Depois |
|---|---|---|
| Nome do produto | Solo Rev | **Rev** |
| Tagline | Motor de Receita | **Seu motor de receita** (EN: Your revenue engine) |
| Slogan | — | Times. Agentes. Automações. Um só motor de receita. |
| Laranja | `#FF7700` (hsl 28 100% 50%) | **`#FF481E`** (hsl 14 100% 56%), texto grafite em cima |
| Base | cinza/branco "Precision OS" | **grafite** `#141414`, superfícies `#0E0E0F/#18181A/#232326` |
| Tema padrão | claro | **escuro** (laranja + grafite é a linha principal); claro segue disponível |
| Tipografia | Inter + JetBrains Mono | **Instrument Sans 600** nos títulos, Inter no texto |
| Degradê laranja→amarelo | botões e títulos do app | **fora do produto** (só campanhas) |
| Logo | PNG da Solo Ventures | **símbolo + `rev`** em SVG, com "powered by Solo Ventures" |
| Ícone do app/PWA | PNG Solo Ventures | **símbolo laranja sem olhos sobre grafite** (192/512/maskable/apple/ico/svg) |
| Avatar do Copilot | ícone Sparkles | **`<rev-presence>`** animado (estados reais: idle/working/waiting…) |
| Carregamento | spinner | **aletas** (`.rev-fins`) onde o Copilot trabalha |
| Canal WhatsApp próprio | Solo API | **Rev API** (só texto; ids, colunas e funções ficam) |
| Nome padrão do agente | Solo AI | **Rev Copilot** |
| "Copiloto" (PT) | Copiloto | **Copilot** — a IDV usa "Copilot" também em português |

## Fora de escopo (de propósito)

- Identificadores internos (`solo_instance_id`, `manage-solo-instances`, valor
  `solo` do provider): renomear quebraria dados e deploy sem ganho para quem usa.
- Banco: nenhuma migração. A cor de nicho legada (`28 100% 50%`) é traduzida
  para o laranja Rev no front.
- Deploy das edge functions: o texto do servidor muda no repositório; o deploy
  segue o fluxo combinado (ver memória "Rev deploy: migrations").
- Domínio revbysolo.com / INPI: checklist da IDV, não engenharia.

## Tarefas

1. Ativos: SVGs oficiais em `src/assets/brand`, `rev-presence.js` em `src/lib/brand`, ícones PWA gerados do SVG.
2. Tokens: `index.css` + `tailwind.config.ts` (cores Rev, Instrument Sans, `.rev-fins`, fim do degradê no produto).
3. Marca em código: `BRAND` (app e servidor) + guardas de teste.
4. Componentes: `RevLogo`, `RevSymbol`, `RevPresence`, `PoweredBySolo`, `RevFins`; `Logo`/`TenantLogo` passam a usá-los.
5. PWA: `manifest.json`, `index.html` (title/meta/OG/theme-color/fonts), `sw.js` (cache novo).
6. Telas públicas: Login (rev.soloventures.com.br) e Definir senha no padrão da IDV.
7. Copilot vivo: avatar animado no chat do Início, com estado ligado ao trabalho real.
8. Texto: Solo API → Rev API, Solo AI → Rev Copilot, Copiloto → Copilot, Solo Rev → Rev.
9. Servidor: `_shared/brand.ts`, e-mails, mensagem de go-live, textos de erro.
