# Sprint 18 — Vendas: os primeiros 20 clientes ativos, MRR R$5.000

> **Período:** 30/11/2026 → 14/02/2027 (11 semanas, contando a semana de festas e uma de folga no fim).
> **Dono:** founder (vende). O agente de IA do Rev faz o primeiro atendimento. O Claude Code produz o site, a LP e o conteúdo.
> **Regra da sprint:** de segunda a sexta, **vender vem antes de construir**. Nada de código de produto
> nesta sprint, a não ser que um cliente pagante esteja travado por causa dele.

---

## 0. Briefing original

1. Site próprio · 2. Landing pages · 3. Time próprio no Rev e CRM para receber os leads, atender e vender ·
4. Divulgação: YouTube, TikTok, X, Threads, WhatsApp, LP, tráfego · 5. Começar por Family & Friends e novas
oportunidades · 6. Vídeos demonstrativos e conteúdo, num estúdio como `Solo Energia\Marketing`, mas dentro de
`SV-01 Rev` · 7. Meta: **20 clientes ativos com MRR de R$5.000**.

---

## 1. A meta em números

**Cliente ativo** = pagou a fatura do mês **e** teve conversas no WhatsApp pelo Rev nos últimos 7 dias.
Cliente que paga e não usa não conta: é o caso da Casa Flow, e ele cancela no mês seguinte.

**MRR** = mensalidade do plano + instâncias WhatsApp. O setup não entra no MRR.

R$5.000 ÷ 20 = **ticket médio de R$250**. A combinação mais simples que chega lá:

| Plano | Preço | Clientes | MRR |
| :-- | --: | --: | --: |
| Starter + 1 instância | R$200 + R$90 | 14 | R$4.060 |
| Growth + 1 instância | R$400 + R$90 | 2 | R$980 |
| Scale (inclusive a Solo Energia, que já paga) | R$1.000+ | 1 | R$1.000+ |
| Starter sem instância (canal oficial) | R$200 | 3 | R$600 |
| **Total** | | **20** | **≈ R$6.640** |

A meta tem margem: dá para dar desconto a Family & Friends e ainda passar de R$5.000.
**Desconto só no setup, nunca na mensalidade** (ver §3).

### Funil de trás para frente

| Origem | Contatos | Conversas | Demos | Clientes |
| :-- | --: | --: | --: | --: |
| Family & Friends + indicações | 100 | 50 | 20 | **9** |
| Outbound no nicho (WhatsApp/Instagram/LinkedIn) | 300 | 60 | 20 | **5** |
| Inbound (conteúdo + LP + tráfego) | 200 leads | 60 | 15 | **5** |
| Já existentes (Solo Energia, WI Advogados) | | | | **1–2** |
| **Total** | | | **~55** | **20** |

Se a taxa de fechamento ficar abaixo de 25% das demos, o problema está na oferta ou na demo, não em
volume. Corrija antes de aumentar o volume.

---

## 2. Para quem vender (ICP)

Empresa brasileira **cuja venda inteira acontece no WhatsApp**, com 1 a 10 vendedores, que recebe
leads de anúncio e perde gente por demora para responder ou por falta de follow-up.

**Nicho principal: integradoras de energia solar.** Temos prova real (a Solo Energia opera no Rev),
conhecemos a dor, temos rede no setor e o case vira conteúdo. **Nichos secundários**, para F&F e
indicações: escritórios de advocacia (WI), clínicas e estética, imobiliárias e corretores.

Fora do ICP agora: quem vende por e-mail, e-commerce de ticket baixo, empresa que não tem lead chegando.

---

## 3. A oferta

- **Planos:** os do catálogo (`billing_products`), sem mudar preço.
- **Oferta Fundador (só os 20 primeiros):** setup isento (normalmente cobrado), **preço travado por
  12 meses**, implantação feita por nós em até 7 dias e acesso direto ao founder no WhatsApp.
  Em troca: depoimento em vídeo depois de 30 dias e uma indicação.
- **Garantia:** se em 30 dias o cliente não tiver respondido os leads mais rápido do que antes, ele cancela sem multa.
- **Pagamento:** cartão ou PIX recorrente pelo Asaas (já em produção). Sem fatura manual.
- **Mensagem central (uma frase):** *"Seu WhatsApp vira uma máquina de vendas: o agente de IA responde
  todo lead em segundos, o CRM se atualiza sozinho e ninguém fica sem follow-up."*

---

## 4. Os 5 blocos de execução

### 4.1 Time Rev no próprio Rev (usar o produto para vender o produto)

Um tenant **"Rev Vendas"** em produção. É também a melhor demo: o lead conversa com o agente e depois
vê o próprio lead dentro do CRM.

- [ ] Criar a equipe "Rev Vendas" com o founder como admin.
- [ ] Conectar um número WhatsApp comercial do Rev (Solo API).
- [ ] Pipeline **Vendas Rev**: `Novo lead → Qualificado → Demo marcada → Demo feita → Proposta → Ganho / Perdido`,
      com motivo de perda obrigatório.
- [ ] Agente SDR no Studio AI: responde em segundos, faz 4 perguntas de qualificação (segmento, nº de
      vendedores, leads/mês, usa CRM hoje?) e **marca a demo** (link de agenda). Transfere para o founder
      se o lead pedir humano ou preço negociado.
- [ ] Formulário público de captação (o `PublicForm` que já existe), usado pelo site e pelas LPs.
- [ ] Sequência de outreach: lead que não marcou demo recebe 3 toques (D+1, D+3, D+7). Quem não fecha
      após a demo recebe um toque no D+2 e outro no D+5.
- [ ] Origem em todo lead: UTM no site e nas LPs, `ctwa_clid` no clique para WhatsApp, Lead Ads pela integração da Sprint 17.
- [ ] Proposta pelo fluxo de proposta → aceite → go-live que já existe.

**Acabou quando:** um lead de teste entra pelo site, é qualificado pelo agente, marca a demo, aparece no
pipeline com a origem correta e recebe o follow-up automático, sem ninguém tocar.

### 4.2 Site + landing pages

Simples e rápido. **Um site estático no Netlify**, fora do repositório do app, numa pasta `SV-01 Rev\Site`.

- [ ] **Site (1 página longa):** promessa → dor (lead esfriando, vendedor sem follow-up) → como funciona
      (3 passos) → demo em vídeo de 2 min → case Solo Energia com números reais → planos e Oferta Fundador
      → FAQ → CTA "Falar no WhatsApp" + formulário.
- [ ] **LP Solar** (`/solar`): a mesma estrutura, com a linguagem do integrador ("conta de luz", "visita
      técnica", "proposta de viabilidade") e o case da Solo em destaque. É para onde vai o tráfego pago.
- [ ] **LP Fundador** (`/fundador`): curta, para mandar no WhatsApp de F&F. Vídeo do founder + oferta + CTA.
- [ ] Pixel do Meta + Google Tag + UTMs em todos os CTAs.
- [ ] Páginas legais (termos e privacidade) apontando para o que já existe no app.

**Acabou quando:** as 3 páginas estão no ar no domínio, abrem bem no celular e um envio de formulário
cria lead no tenant "Rev Vendas" com a UTM.

### 4.3 Estúdio de conteúdo `SV-01 Rev\Marketing`

O mesmo modelo do Solo Studio, com a marca Rev. **Copiar a estrutura, não o conteúdo.**

```
SV-01 Rev\Marketing\
  00_entrada\     gravações brutas, telas capturadas
  01_projetos\    AAAA-MM-DD_slug\ (roteiro, saida\final.mp4, capa, legenda)
  02_modelos\     demo-60s, demo-longa-youtube, case-cliente, dor-do-dia, carrossel, building-in-public
  03_marca\       cores, fontes, logo Rev, voz, CTAs
  04_biblioteca\  transcrições, prints do app, depoimentos
  05_pauta\       pauta.csv
  06_prontos\     AAAA-MM\<id>_<slug>\ + INDICE.md
  skills\  tools\ README.md  AGENTS.md  CLAUDE.md
```

- [ ] Copiar `tools\` e as skills genéricas (`cortes`, `edicao-video`, `legenda-post`, `locucao`,
      `carrossel`, `qa-publicacao`) e trocar o prefixo "solo" por "rev". Não copiar `solo-3d` nem `solo-acervo`.
- [ ] `03_marca`: definir paleta, fonte, logo e **voz** do Rev (direta, sem jargão, falando de vendas e não de IA).
- [ ] `CLAUDE.md` / `AGENTS.md` com as regras: nenhum dado de cliente na tela sem autorização, nenhum
      número inventado, geração paga só com estimativa e ok do founder.
- [ ] **Banco de gravações (1 sessão de 2h na S1):** gravar a tela das 6 cenas que mais vendem:
      1) lead chega e o agente responde em segundos · 2) agente qualifica e marca a demo · 3) o CRM se
      atualiza sozinho · 4) follow-up automático · 5) dashboard de origem/ROI · 6) Copilot resumindo a conversa.
      Todo conteúdo da sprint sai desse banco.

**Acabou quando:** o pedido "faz um corte de 45s da cena 1 para Reels" devolve vídeo, capa e legenda
prontos em `01_projetos\...\saida\`.

### 4.4 Divulgação: um papel por canal

| Canal | Papel | Formato | Cadência |
| :-- | :-- | :-- | :-- |
| **WhatsApp** | fechar | lista F&F, status diário, mensagem 1:1 | todo dia |
| **YouTube** | provar e ser achado | demo longa (8–12 min), tutorial, case | 1/semana |
| **TikTok + Reels + Shorts** | alcance | cortes de 30–60s do banco de cenas (a mesma peça nos três) | 4/semana |
| **X + Threads** | founder / building in public | bastidores, números da jornada até 20 clientes, aprendizados | 1/dia (curto) |
| **Tráfego pago (Meta)** | escala controlada | clique para WhatsApp → agente SDR; LP Solar | a partir da S5 |

**Uma peça vira cinco:** demo longa no YouTube → 3 cortes (TikTok/Reels/Shorts) → 1 post no X/Threads →
1 status no WhatsApp. O Claude Code faz os cortes, as legendas e as adaptações. O founder grava e aprova.

**Tráfego pago, com regras:**
- Começa só quando a LP Solar estiver no ar **e** o fluxo do §4.1 tiver passado no "acabou quando".
- Orçamento de teste: **R$40/dia por 4 semanas (~R$1.100)**, 2 conjuntos × 3 criativos do banco de cenas.
- **CAC máximo: R$750** (3 meses de ticket médio). Custo por demo acima de R$190 por 2 semanas → pausar e trocar o criativo.
- Criativo nomeado com o código do estúdio (`R001-V1`) para o rastreio da Sprint 16 somar por vídeo.

### 4.5 Prospecção ativa (F&F e novas oportunidades)

- [ ] **Lista F&F (S1):** 100 nomes no pipeline "Vendas Rev", com a coluna *quem é / tem empresa que vende
      por WhatsApp? / conhece quem tenha?*. Conta quem pode comprar **e** quem pode indicar.
- [ ] **Mensagem F&F** (pessoal, nunca em massa): *"Fulano, lancei o Rev, que transforma o WhatsApp de
      venda em máquina: IA responde lead na hora e o CRM se atualiza sozinho. Estou pegando os 20
      primeiros clientes com condição de fundador. Faz sentido para você ou conhece alguém que vende pelo
      WhatsApp e perde lead? [link /fundador]"*
- [ ] **Outbound Solar (a partir da S3):** 300 integradoras (Instagram, Google Maps, grupos do setor), 20
      abordagens/dia. Abordagem: o vídeo do case da Solo + "posso te mostrar em 15 min?".
- [ ] **Indicação:** todo cliente fechado recebe o pedido de "1 nome" no dia da implantação e no D+30.

### 4.6 Implantação e retenção (é o que faz contar como "ativo")

O onboarding hoje é montado à mão. Com 20 clientes isso trava, então ele vira um roteiro fixo.

- [ ] **Playbook de implantação em 7 dias** (`docs/vendas/playbook_implantacao.md`):
      D0 contrato pago → D1 call de 45 min (discovery) → D2–D4 montar a equipe, conectar o WhatsApp, pipeline
      a partir do modelo do nicho, agente treinado → D5 go-live → D7 check-in.
- [ ] **Modelo de nicho Solar** (pipeline + perguntas do agente + respostas prontas) para clonar, sem montar do zero.
- [ ] **Check-ins:** D7, D14 e D30. Sinal vermelho = 3 dias sem conversa → o founder liga no mesmo dia.
- [ ] **Capacidade:** no máximo 4 implantações por semana. Se a fila passar disso, segura o tráfego pago, não a qualidade.

---

## 5. Plano semana a semana

Meta acumulada de **clientes ativos** ao fim de cada semana. Se uma semana fechar abaixo da meta, a
primeira coisa da semana seguinte é a revisão do §6, antes de qualquer outra tarefa.

| Sem. | Datas | Foco | Entregas | Demos (acum.) | Clientes (acum.) |
| :-- | :-- | :-- | :-- | --: | --: |
| S1 | 30/11–06/12 | **Fundação** | decisões D1–D4 (§7); tenant "Rev Vendas" no ar (§4.1); lista F&F com 100 nomes; pasta Marketing criada; gravação do banco de cenas; **as primeiras 20 mensagens F&F já na quarta** | 3 | 1 (Solo) |
| S2 | 07/12–13/12 | **F&F a pleno** | as 100 mensagens F&F enviadas; LP Fundador + site v1 no ar; 1ª demo no YouTube; 4 cortes | 10 | 3 |
| S3 | 14/12–20/12 | **Prova** | vídeo do case Solo Energia; LP Solar no ar; playbook + modelo Solar; começa o outbound Solar (20/dia) | 18 | 6 |
| S4 | 21/12–03/01 | **Festas (ritmo leve)** | conteúdo agendado para 2 semanas; implantar quem fechou; montar a lista de 300 integradoras; follow-up dos F&F mornos | 22 | 7 |
| S5 | 04/01–10/01 | **Liga o tráfego** | tráfego de teste no ar (§4.4); outbound 20/dia; 1º depoimento de cliente fundador | 28 | 9 |
| S6 | 11/01–17/01 | **Ritmo** | otimizar o criativo vencedor; 2ª demo longa; pedido de indicação a todos os clientes | 34 | 11 |
| S7 | 18/01–24/01 | **Ritmo** | dobrar a verba do conjunto vencedor (se CAC < R$750); case de um cliente novo | 40 | 14 |
| S8 | 25/01–31/01 | **Ritmo** | outbound + indicações; revisão de churn (alguém em sinal vermelho?) | 46 | 16 |
| S9 | 01/02–07/02 | **Fechamento** | último empurrão nos negócios em "Proposta"; a Oferta Fundador encerra em 07/02 (urgência real) | 52 | 19 |
| S10 | 08/02–14/02 | **Folga + ativação** | implantar os últimos, garantir 20 **ativos** (pagos + usando), retrospectiva | 55 | **20** |

### Rotina fixa do founder (todo dia útil)

| Bloco | Tempo | O quê |
| :-- | :-- | :-- |
| 08:30 | 15 min | abrir o pipeline "Vendas Rev": quem respondeu, quem tem demo hoje |
| 09:00 | 90 min | **prospecção** (F&F e depois outbound): 20 abordagens 1:1 |
| 11:00 | até 2 demos | demos de 20 min (roteiro abaixo) |
| 14:00 | 60 min | implantação de clientes |
| 17:00 | 30 min | conteúdo: gravar 1 peça ou aprovar o que o Claude Code produziu + 1 post no X/Threads |

**Roteiro da demo (20 min):** 3 min de perguntas sobre a operação dele → 2 min "manda uma mensagem
para este número agora" (ele vê o agente respondendo e o lead caindo no CRM) → 8 min do fluxo no nicho
dele → 3 min de planos e Oferta Fundador → fechar o próximo passo **na call** (link de pagamento ou data
de implantação). Sem "vou te mandar uma proposta e você me fala".

---

## 6. Placar semanal (toda sexta, 30 min)

Montado no dashboard do tenant "Rev Vendas". Seis números e nada mais:

| Métrica | Alvo |
| :-- | :-- |
| Abordagens 1:1 na semana | ≥ 100 |
| Demos feitas | ver tabela §5 |
| Demo → cliente | ≥ 30% |
| Clientes ativos / MRR | ver tabela §5 |
| Clientes em sinal vermelho | 0 |
| Peças de conteúdo publicadas | ≥ 6 |

**Regras de correção:**
- Poucas demos → mais abordagens e uma mensagem melhor (não mais conteúdo).
- Demos sem fechamento → rever a oferta e o roteiro, ouvir a gravação de 2 demos perdidas e ler os motivos de perda.
- Cliente fechado sem uso → parar de vender por 2 dias e consertar a implantação.

---

## 7. Decisões do founder (fechar na S1, segunda-feira)

| # | Decisão | Recomendação |
| :-- | :-- | :-- |
| V1 | Domínio do site | um `.com.br` curto do Rev, comprado na S1 |
| V2 | Nicho principal | **solar** (temos prova e rede) |
| V3 | Valor normal do setup (para a isenção do Fundador ter valor) | R$500 (Starter) / R$1.500 (Growth+) mostrados como "isento" |
| V4 | Número WhatsApp comercial do Rev | chip novo, dedicado, na Solo API |
| V5 | Verba de tráfego | R$1.100 de teste (S5–S8); dobra só com CAC < R$750 |
| V6 | Contratar SDR? | **não nesta sprint**. O agente SDR + o founder dão conta de 55 demos. Reavaliar com 10 clientes |

---

## 8. Riscos

| Risco | Sinal | Resposta |
| :-- | :-- | :-- |
| Founder volta a codar | menos de 100 abordagens na semana | a regra da sprint: vender antes de construir; bug só se travar cliente pagante |
| Implantação vira gargalo | fila > 4 por semana | modelo de nicho + playbook; segurar o tráfego |
| Churn estilo Casa Flow | 3 dias sem conversa | ligação no mesmo dia; garantia de 30 dias força o acompanhamento |
| Festas derrubam dezembro | S4 abaixo da meta | já está previsto (meta leve na S4) e a S10 é folga |
| Tráfego queima verba | custo por demo > R$190 | pausar, trocar o criativo, nunca subir verba para "aprender" |
| Produto falha na demo | erro ao vivo | demo sempre no tenant "Rev Vendas", testada às 08:30 do mesmo dia |

---

## 9. Acabou quando

- [ ] **20 clientes ativos** (pagos no Asaas + conversas nos últimos 7 dias), visíveis no Admin.
- [ ] **MRR ≥ R$5.000** em contratos recorrentes (sem setup).
- [ ] Site + LP Solar + LP Fundador no ar, gerando lead com origem no tenant "Rev Vendas".
- [ ] Estúdio `SV-01 Rev\Marketing` funcionando, com ≥ 40 peças publicadas e o índice em `06_prontos\INDICE.md`.
- [ ] ≥ 5 depoimentos em vídeo de clientes fundadores.
- [ ] Playbook de implantação usado em todos os clientes novos, com ≤ 7 dias do pagamento ao go-live.
- [ ] Retrospectiva escrita: canal com o menor CAC, nicho que fecha mais rápido e o que muda para os próximos 50.
