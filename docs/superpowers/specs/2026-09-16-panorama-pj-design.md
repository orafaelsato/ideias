# Panorama PJ — Design

**Date:** 2026-09-16
**Target:** `Interface_Caixa_79.html` (single-file HTML app, 4322 lines, no build step, no framework)
**Status:** approved by the user (explicit advance approval to plan, self-approve and execute to completion)

## Goal

Add a Panorama screen to the PJ panel: one place that answers "what is in my
book, where are the gaps, who do I call next, and who is this client" — over
the 49 real PJ columns the app already loads.

## Why this is needed

An inventory of all 18 existing render functions found:

- **No charting library.** Zero matches for chart.js, d3, echarts, plotly,
  apexcharts. No `<canvas>`, no `getContext`.
- **Three `<svg>` elements in the whole app:** one investment donut (PF only),
  one dead `invRing`, one Outlook brand icon.
- **No distribution by faixa de faturamento anywhere.** Rating appears only as
  four counters (AA/B/C/D), never as a visual.
- **No rendered cross-tab of two variables.** `computeEscopoPF` computes
  segmento × product penetration but has no caller — it is dead code.

So the four views requested do not duplicate anything that exists.

## Scope — four views, one screen

The screen is one `<section>` with four tabs, not four screens. Tabs share the
same filtered row set so a filter chosen in one carries to the others.

### 1. Visão agregada

Answers "how is the whole book doing".

- Distribution of clients by **faixa de faturamento** (the A/B/C bands:
  360k–4.8M, 4.8M–16M, 16M–50M, plus below and above the recorte) as a
  horizontal bar chart with counts and share.
- Distribution by **rating** (AA, A, B, C, D and worse) as a bar chart.
- **Product penetration** across all 15 PJ products, sorted by penetration,
  showing count and percent — the existing `renderDash` bars show this too,
  but only as a flat list; here it is sorted and comparable.
- **Faturamento concentration**: what share of the book's total faturamento
  sits in the top 10% of clients (a Lorenz-style cumulative curve).
- **Cadastral coverage**: percent with telefone, e-mail, CNAE, bairro.

### 2. Cruzamentos

Answers "where are the gaps".

A 2-D matrix (heatmap) with selectable axes. Rows and columns come from a
fixed list of dimensions the data supports: faixa de faturamento, rating,
carteira, bairro, CNAE, regime SICLI, faixa de empregados, restrição (sim/não).
The cell value is selectable: client count, total faturamento, or average
product count.

Cells carry the number as text, not colour alone.

### 3. Ranking e priorização

Answers "who do I call next".

A sorted queue with a score per client, reusing the method already documented
in the Motor Comercial PJ artifact and adapted to the real 49 columns:

```
score = 0.35·Valor + 0.30·Gap + 0.20·(100 − Risco) + 0.15·Cadastro
```

- **Valor** — faturamento on a log scale (60%), empregados (20%), volume de
  crédito (20%).
- **Gap** — share of the faixa kit not yet sold (60%) plus weighted share of
  all 15 products not sold (40%).
- **Risco** — the six restriction flags (SINAD, CADIN, SERASA, SICCF, CSPC,
  SICOW) plus an aggravation for rating C or worse.
- **Cadastro** — telefone, e-mail, bairro, CNAE present.

Each row shows the next best action: the highest-weight product missing from
the client's faixa kit.

### 4. Ficha 360

Answers "who is this client".

One client, everything the 49 columns hold, on one screen: identification and
rating, the four score axes, the 15 products as present/absent chips, the six
restriction flags, the up-to-five sócios with their CPFs, address and contact,
and the digital presence fields (site, facebook, instagram).

Reached by clicking any row in Ranking or any cell drill-down in Cruzamentos.

## Integration — how it attaches without breaking the app

The app has **no router, no init function, and two different visibility
mechanisms**. `#empty` and `#hub` use `.hidden`; `#detail` and `#afin` use
`.active`. There is no central `showScreen()` — every transition is hand-written.

The Panorama screen copies the **`afin` pattern**, which is the only screen
already written as a self-contained open/close/render triple.

- **HTML**: new `<section class="panopage" id="panorama">` inserted after line
  1204 (the `</section>` that closes `#afin`), before line 1206 which closes
  `.wrap`.
- **CSS**: `.panopage{display:none}` / `.panopage.active{display:block}` added
  near line 481, next to the existing `.afinpage` rules.
- **Nav**: a `<button id="btnPano">` inside `.rgroup`, after line 1071.
- **JS**: `openPano()` / `closePano()` / `renderPano()` defined after line 2845,
  immediately following `closeAfin`, where `$` and all helpers already exist.

**Four existing places must also be touched or the screen leaks across others:**

1. `closeAfin()` (line 2845) and the `#afinCarteiras` handler (line 2968) —
   add the un-`active` for `#panorama`.
2. `openCart()` (line 1980) and `#btnBack` (line 1995) — clear `#panorama`'s
   `.active`, or it renders on top of `#detail`.
3. `desconectarPlanilha()` (lines 2266–2268) — reset `#panorama`, or logout
   leaves it visible over `#empty`.
4. `applySegButtons()` (lines 1976–1979) — register `btnPano` as PJ-only, since
   that function hard-codes each button id and buttons absent from it stay
   visible in both PJ and PF modes.

**Escape key**: three loosely-guarded `Escape` listeners already fire at once
(lines 1637, 2096, 4307). The Panorama handler must guard on its own `.active`
class or it will fight them.

## Data access

Read-only. No new ingestion path, no change to any existing structure.

- `DATA` (line 1855) maps carteira label → rows array.
- `rowsFor(current)` (line 1960) returns rows for the open carteira; `'ALL'`,
  `'ALL_PJ'` and `'ALL_PF'` flatten every visible carteira.
- Rows are objects keyed by the `k` field of `COLS_DEFAULT`.
- Panorama reads through `rowsFor(current)` and applies the same `filtered()`
  logic already used by the table, so it agrees with what the user sees.

Nothing is written back. No localStorage key is added.

## Colour

The app is deliberately single-theme — zero `prefers-color-scheme`, zero
`data-theme`. The new views inherit that and do not add dark mode.

Existing tokens: `--azul #0066B3`, `--oceano #004F9F`, `--navy #082544`,
`--laranja #F7941E`, `--ok #1E9E63`, `--warn #E8871E`, `--risco #D8443C`.

**Categorical multi-hue palettes were tested and rejected.** Running the
dataviz validator over CAIXA-derived hues failed on every combination: violet
against the CAIXA blue scores ΔE 2.9 under deuteranopia and 13.1 under normal
vision, both below the floor; the CAIXA orange sits at 2.22:1 against a white
surface.

The fix is not a different set of hues — it is that **none of these dimensions
is categorical**. Faixa de faturamento, rating, empregado bands and every
heatmap value are *ordinal or magnitude*, so they take a **sequential ramp of a
single hue**, which is what the method prescribes for magnitude:

```
#E3EEF7  #B8D4EA  #7FB0D6  #3D82BD  #0066B3  #004F9F
```

Verified monotonic in luminance (0.842 → 0.081). Text on the ramp switches from
`--navy` to white at `#3D82BD`: the lightest step gives 13.13:1 against navy,
the darkest 8.02:1 against white.

`--ok` / `--warn` / `--risco` stay reserved for state (restriction present,
rating band) and are never reused as a series colour. Every mark carries its
value as text, so colour is never the only channel.

## Testing

No test framework exists in the file and none is added. Verification is:

1. **A synthetic portfolio generator** producing rows with all 49 PJ columns,
   with known, hand-checkable aggregates. No real client data.
2. **Assertion-based self-checks** for the pure functions (faixa assignment,
   score axes, cross-tab counts) that run in Node against the extracted
   functions and fail loudly on a wrong number.
3. **Browser verification with Playwright + Chromium** (`/opt/pw-browsers/chromium`):
   load the modified file, inject the synthetic portfolio, open Panorama, assert
   each tab renders its expected element counts, capture a screenshot, and
   assert zero console errors and no horizontal page scroll.

`agent-browser vercel` was requested for the browser step but no such tool
exists in this session; Playwright is used instead.

## Out of scope

- PF panel. The request is the PJ panel; `PANEL_MODE` PF keeps its own screens.
- Any change to ingestion, persistence, or the existing 18 render functions.
- Dark mode.
- Export/download of the new views.
