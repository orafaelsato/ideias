# Panorama PJ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a four-tab Panorama screen to the PJ panel of `Interface_Caixa_79.html` — aggregate view, cross-tabs, ranked queue, and a 360 client sheet — over the 49 real PJ columns.

**Architecture:** The Panorama is built as a self-contained module in separate files under the scratchpad (`pano-core.js`, `pano-render.js`, `pano.css`, `pano-shell.html`), developed and tested in isolation, then injected into the single-file app in one final task. This keeps parallel workers off the same 2.7 MB file. The module reads the host app's globals (`rowsFor`, `filtered`, `PRODKEYS`, `RESTRKEYS`, `toNum`, `flag`, `ratingBucket`, `restrCount`, `cnpjMask`) and writes nothing back.

**Tech Stack:** Vanilla ES5-compatible JS (the host file uses no build step, no modules, no framework). Inline SVG and CSS widths for all marks — no charting library, matching the host. Node 22 for unit self-checks. Playwright + Chromium at `/opt/pw-browsers/chromium` for browser verification.

**Spec:** `docs/superpowers/specs/2026-09-16-panorama-pj-design.md`

## Global Constraints

- **Working copy only.** All edits target `/tmp/claude-0/-home-user-ideias/2a0ec14f-67a8-5038-88d0-0dc6364ea691/scratchpad/caixa/interface.html`. Never touch `/root/.claude/uploads/...` or `interface.original.html`.
- **No real client data.** Every fixture is synthetic. No CNPJ, CPF, name, phone or e-mail of a real client appears in any file.
- **No new dependency.** No script tag added to the host. No charting library.
- **Host style, not modern style.** `var`/`function` declarations, no optional chaining, no `??`, no arrow-only APIs in code injected into the host — the file targets SharePoint preview and mobile WebViews.
- **Read-only against app state.** Panorama never mutates a row, never adds a localStorage key, never re-parses the workbook.
- **Value contract:** money/num fields are Numbers via `toNum()`; product flags are integers 1/0; `rating` is a raw string read through `ratingBucket(r.rating)`; restriction flags are read from `r['_'+key]`; carteira is `r._label`.
- **`crot` trap:** `fieldKind()` (line 2046) lists only `fat,vol,saldo,empregados,ano` as numeric, so a manually edited `crot` is stored as a **string**. Always wrap `crot` in `toNum()` before arithmetic.
- **Single theme.** No dark mode, no `prefers-color-scheme` — the host has none.
- **Sequential ramp only:** `#E3EEF7 #B8D4EA #7FB0D6 #3D82BD #0066B3 #004F9F`. Text on the ramp is `--navy` for the first three steps, white from `#3D82BD` on. `--ok/--warn/--risco` are reserved for state. Every mark shows its value as text.

---

### Task 1: Synthetic portfolio generator

**Files:**
- Create: `scratchpad/caixa/synth.js`

**Interfaces:**
- Produces: `makePortfolio(seed, n)` → array of row objects with all 49 `COLS_DEFAULT` keys plus `_label`, `_seg:'PJ'`, `_row`, the six raw restriction keys and their `_`-prefixed normalized flags. Also `KNOWN` — a hand-computed expectations object for the default seed, used by Task 2's checks.

- [ ] **Step 1: Write the generator with a deterministic PRNG**

```js
// scratchpad/caixa/synth.js
'use strict';
var PRODKEYS=['pix','cob','azul','cacr','tag','vt','frota','folha','pagfor',
  'segvida','consimob','consauto','openfin','optin','cartao'];
var RESTRKEYS=['sinad','cadin','serasa','siccf','cspc','sicow'];
function rng(seed){var s=seed;return function(){s=(s*1664525+1013904223)%4294967296;return s/4294967296;};}

function makePortfolio(seed,n){
  var r=rng(seed||20260916), out=[], i, k;
  var carts=['41','76','79'];
  var bairros=['Centro','Jardim Aquarius','Vila Ema','Satelite','Urbanova','Putim'];
  var cnaes=['4781400','8630503','4321500','5611201','4930202','4520001'];
  var ratings=['AA','A','B','B','C','D'];
  for(i=0;i<(n||120);i++){
    var band=r(), fat;
    if(band<0.10) fat=80000+r()*270000;          // below the recorte
    else if(band<0.55) fat=360000+r()*4400000;   // faixa A
    else if(band<0.85) fat=4800000+r()*11200000; // faixa B
    else if(band<0.97) fat=16000000+r()*34000000;// faixa C
    else fat=50000000+r()*30000000;              // above the recorte
    var row={
      cliente:'Empresa Sintetica '+(i+1)+' Ltda',
      cnpj:String(10000000000000+Math.floor(r()*8999999999999)),
      cart:['PJ01','PJ02','PJ03'][Math.floor(r()*3)],
      empregados:Math.floor(r()*180)+1,
      nepj01:r()<0.3?1:0, nepj02:r()<0.2?1:0,
      rating:ratings[Math.floor(r()*ratings.length)],
      regime:r()<0.5?'SIMPLES':'PRESUMIDO',
      fat:Math.round(fat), ano:2025,
      vol:r()<0.55?Math.round(fat*(0.04+r()*0.16)):0,
      saldo:Math.round(fat*0.01*r()),
      crot:r()<0.5?Math.round(fat*0.002*r()):'',   // sometimes '' — exercises the crot trap
      obs:'', integ:r()<0.9?'REGULAR':'IRREGULAR',
      cnae:cnaes[Math.floor(r()*cnaes.length)],
      endereco:'Rua Sintetica '+(i+1), bairro:bairros[Math.floor(r()*bairros.length)],
      cidade:'Sao Jose dos Campos',
      email:r()<0.62?('contato'+i+'@exemplo.test'):'',
      telefone:r()<0.78?('(12) 3000-'+(1000+i)):'',
      site:'', facebook:'', instagram:'',
      _label:carts[Math.floor(r()*3)], _seg:'PJ', _row:i+2
    };
    for(k=0;k<PRODKEYS.length;k++) row[PRODKEYS[k]]=r()<0.34?1:0;
    for(k=1;k<=5;k++){ row[k===1?'socio':'socio'+k]=r()<(0.9-k*0.15)?('Socio Sintetico '+i+'.'+k):'';
      row[k===1?'cpfsocio':'cpfsocio'+k]=row[k===1?'socio':'socio'+k]?String(10000000000+Math.floor(r()*89999999999)):''; }
    var hasRestr=r()<0.16;
    for(k=0;k<RESTRKEYS.length;k++){
      var on=hasRestr&&r()<0.34;
      row[RESTRKEYS[k]]=on?'CONSTA':'NADA CONSTA';
      row['_'+RESTRKEYS[k]]=on?1:0;
    }
    out.push(row);
  }
  return out;
}
if(typeof module!=='undefined') module.exports={makePortfolio:makePortfolio,PRODKEYS:PRODKEYS,RESTRKEYS:RESTRKEYS};
```

- [ ] **Step 2: Verify it runs and produces all 49 keys**

Run: `cd scratchpad/caixa && node -e "var s=require('./synth');var p=s.makePortfolio(20260916,120);console.log('rows',p.length,'keys',Object.keys(p[0]).length);console.log('faixas ok', p.every(function(r){return typeof r.fat==='number';}));"`
Expected: `rows 120`, `keys` at least 49, `faixas ok true`.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers
git commit -m "docs: add Panorama PJ spec and plan"
```

---

### Task 2: Pure calculation core

**Files:**
- Create: `scratchpad/caixa/pano-core.js`
- Test: `scratchpad/caixa/pano-core.test.js`

**Interfaces:**
- Consumes: `makePortfolio` from Task 1.
- Produces, all pure and side-effect free:
  - `faixaDe(fat)` → `'<A'|'A'|'B'|'C'|'>C'`
  - `kitDaFaixa(faixa)` → array of product keys
  - `axes(row)` → `{valor, gap, risco, cadastro, score, kitPct, nProd, alvo}` — every number 0–100 except `nProd` and `alvo` (a product key or `null`)
  - `agregado(rows)` → `{porFaixa, porRating, penetracao, concentracao, cobertura}`
  - `crossTab(rows, dimX, dimY, measure)` → `{xs, ys, cells, max}`
  - `dimensoes()` → the list of selectable dimensions
  - `rankear(rows)` → rows sorted by score desc, each carrying its `axes()` result

- [ ] **Step 1: Write the failing test**

```js
// scratchpad/caixa/pano-core.test.js
var assert=require('assert');
var core=require('./pano-core');
var synth=require('./synth');

// faixa boundaries are exact, not approximate
assert.strictEqual(core.faixaDe(359999),'<A');
assert.strictEqual(core.faixaDe(360000),'A');
assert.strictEqual(core.faixaDe(4799999),'A');
assert.strictEqual(core.faixaDe(4800000),'B');
assert.strictEqual(core.faixaDe(15999999),'B');
assert.strictEqual(core.faixaDe(16000000),'C');
assert.strictEqual(core.faixaDe(50000000),'C');
assert.strictEqual(core.faixaDe(50000001),'>C');

// a client with every product has gap 0; one with none has gap 100
var full={fat:1000000,empregados:10,vol:0,rating:'AA',telefone:'x',email:'x',bairro:'x',cnae:'x'};
var none=JSON.parse(JSON.stringify(full));
synth.PRODKEYS.forEach(function(k){full[k]=1;none[k]=0;});
synth.RESTRKEYS.forEach(function(k){full['_'+k]=0;none['_'+k]=0;});
assert.strictEqual(Math.round(core.axes(full).gap),0,'full kit must score gap 0');
assert.strictEqual(Math.round(core.axes(none).gap),100,'empty kit must score gap 100');

// risco: no restriction and rating AA is 0; all six restrictions and rating D is 100
assert.strictEqual(core.axes(full).risco,0);
var risky=JSON.parse(JSON.stringify(none)); risky.rating='D';
synth.RESTRKEYS.forEach(function(k){risky['_'+k]=1;});
assert.strictEqual(core.axes(risky).risco,100);

// crot stored as a string must not poison the aggregate (the fieldKind trap)
var rows=synth.makePortfolio(20260916,120);
rows[0].crot='1.234,56';
var ag=core.agregado(rows);
assert.ok(isFinite(ag.concentracao.total),'concentracao total must stay finite with a string crot');

// every row lands in exactly one faixa bucket, and the buckets sum to the row count
var soma=Object.keys(ag.porFaixa).reduce(function(a,k){return a+ag.porFaixa[k];},0);
assert.strictEqual(soma,rows.length,'faixa buckets must partition the rows');

// penetration of a product equals the count of rows carrying it
var pen=ag.penetracao.filter(function(p){return p.k==='folha';})[0];
var manual=rows.filter(function(r){return r.folha;}).length;
assert.strictEqual(pen.n,manual,'penetration count must match a manual count');

// crossTab cells sum to the row total for the count measure
var ct=core.crossTab(rows,'faixa','rating','n');
var tot=0; ct.cells.forEach(function(row){row.forEach(function(c){tot+=c.v;});});
assert.strictEqual(tot,rows.length,'crossTab count cells must sum to the row count');

// ranking is monotonically non-increasing by score
var rk=core.rankear(rows);
for(var i=1;i<rk.length;i++) assert.ok(rk[i-1]._ax.score>=rk[i]._ax.score,'ranking must be sorted desc');

console.log('pano-core: all assertions passed ('+rows.length+' rows)');
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `cd scratchpad/caixa && node pano-core.test.js`
Expected: FAIL — `Cannot find module './pano-core'`.

- [ ] **Step 3: Implement `pano-core.js`**

Implement each exported function to satisfy the assertions above. Required semantics:

- `faixaDe`: `<360000` → `'<A'`; `[360000,4800000)` → `'A'`; `[4800000,16000000)` → `'B'`; `[16000000,50000000]` → `'C'`; `>50000000` → `'>C'`. Note faixa C is inclusive at 50000000.
- `kitDaFaixa`: A = `pix,azul,cob,cartao,optin`; B = A + `folha,vt,cacr,pagfor`; C = B + `frota,tag,segvida,consimob,openfin`; `<A` uses the A kit, `>C` uses the C kit.
- `axes.valor` = `0.6·log10norm(fat,360000,50000000) + 0.2·log10norm(1+empregados,1,201) + 0.2·log10norm(1+vol,1,5000001)`, each term scaled to 0–100 and clamped.
- `axes.gap` = `0.6·(percent of the faixa kit missing) + 0.4·(weighted percent of all 15 products missing)`. Product weights: folha 18, cob 14, cacr 12, cartao 10, pagfor 8, segvida 7, consimob 6, consauto 5, frota 5, tag 4, vt 4, azul 4, pix 2, optin 2, openfin 1.
- `axes.risco` = `min(100, (restrictionsOn/6)*70 + (ratingBucket is C or D ? 30 : 0))`. With zero restrictions and rating AA this is exactly 0; with six and rating D exactly 100.
- `axes.cadastro` = 25 points each for non-empty `telefone`, `email`, `bairro`, `cnae`.
- `axes.score` = `0.35·valor + 0.30·gap + 0.20·(100−risco) + 0.15·cadastro`.
- `axes.alvo` = highest-weight product missing from the faixa kit; if the kit is complete, the highest-weight product missing overall; `null` if none.
- `agregado.porFaixa` / `porRating`: plain count maps. `porRating` keys are the `ratingBucket` outputs `AA,B,C,D,N`.
- `agregado.penetracao`: array of `{k, l, n, pct}` for the 15 products, sorted by `n` descending.
- `agregado.concentracao`: `{total, curva}` where `curva` is the cumulative faturamento share at each decile, computed over rows sorted by `fat` descending. Wrap every money read in `toNum`.
- `agregado.cobertura`: `{telefone, email, cnae, bairro}` as percentages.
- `dimensoes()` returns `faixa, rating, cart, bairro, cnae, regime, empregados, restricao` with a `valueOf(row)` per dimension.
- `crossTab(rows,dimX,dimY,measure)`: `measure` is `'n'` (count), `'fat'` (summed faturamento) or `'prod'` (average product count). Returns `xs`, `ys` (sorted label arrays), `cells` (a `ys.length × xs.length` matrix of `{v, n}`) and `max`.
- Re-implement `toNum`, `flag` and `ratingBucket` locally with the host's exact semantics so the file runs under Node; when injected, the host's versions win because the module reads them off the global scope if present.

Export everything under `module.exports` guarded by `typeof module!=='undefined'`.

- [ ] **Step 4: Run the test until it passes**

Run: `cd scratchpad/caixa && node pano-core.test.js`
Expected: `pano-core: all assertions passed (120 rows)`

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers
git commit -m "feat: add Panorama calculation core with assertions"
```

---

### Task 3: Screen shell — CSS and markup

**Files:**
- Create: `scratchpad/caixa/pano.css`
- Create: `scratchpad/caixa/pano-shell.html`

**Interfaces:**
- Produces: a `<section class="panopage" id="panorama">` whose inner structure Task 4 fills. Required ids: `#panoBack`, `#panoCarteiras`, `#panoTabs` (holding four `<button class="panotab" data-tab="agregado|cruz|rank|ficha">`), `#panoWrap`, and one container per tab: `#panoAgregado`, `#panoCruz`, `#panoRank`, `#panoFicha`.

- [ ] **Step 1: Write `pano.css`**

Mirror the `.afinpage` pattern exactly: `.panopage{display:none}` and `.panopage.active{display:block}`. Reuse the host's existing tokens (`--azul`, `--navy`, `--linha`, `--claro`, `--ok`, `--warn`, `--risco`) — declare no new colour variables except the six-step ramp, as `--r1`…`--r6`. Style: the tab bar, a bar-chart row (label / track / fill / value), the heatmap grid, the ranked table, and the ficha layout. Every fill carries its value as adjacent text. Include `@media(prefers-reduced-motion:reduce)` and a visible `:focus-visible`. Keep the whole file under 200 lines.

- [ ] **Step 2: Write `pano-shell.html`**

The bare section with the tab bar and four empty containers, no data. Copy the `.afin-bar` header structure so it matches the existing screen furniture.

- [ ] **Step 3: Verify both files are syntactically sound**

Run: `cd scratchpad/caixa && node -e "var fs=require('fs');var css=fs.readFileSync('pano.css','utf8');var o=(css.match(/{/g)||[]).length,c=(css.match(/}/g)||[]).length;if(o!==c)throw new Error('CSS braces '+o+' vs '+c);var h=fs.readFileSync('pano-shell.html','utf8');['panoBack','panoTabs','panoWrap','panoAgregado','panoCruz','panoRank','panoFicha'].forEach(function(id){if(h.indexOf('id=\"'+id+'\"')<0)throw new Error('missing '+id);});console.log('shell ok');"`
Expected: `shell ok`

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers
git commit -m "feat: add Panorama screen shell"
```

---

### Task 4: Renderers for the four tabs

**Files:**
- Create: `scratchpad/caixa/pano-render.js`

**Interfaces:**
- Consumes: every export of `pano-core.js` (Task 2); the ids from `pano-shell.html` (Task 3).
- Produces: `renderPano()`, `openPano()`, `closePano()`, `panoSetTab(name)`, `panoFicha(cnpjDigits)`. `renderPano()` reads `typeof filtered==='function' ? filtered() : rowsFor(current)` so it agrees with the table the user sees.

- [ ] **Step 1: Implement the four renderers**

- **Agregado** — faixa bars (fixed order `<A,A,B,C,>C`), rating bars (`AA,B,C,D,N`), the 15 product-penetration bars sorted descending, the concentration curve as an inline SVG polyline with an explicit `viewBox` leaving room for its outermost labels, and four coverage figures. Every bar shows count and percent as text.
- **Cruz** — two `<select>`s for the axes, one for the measure, and the matrix. Cell background is the ramp step by value; cell text is the value, `--navy` on steps 1–3 and white on 4–6. Clicking a cell filters the Rank tab to that intersection.
- **Rank** — the sorted queue: cliente, carteira, faixa, score, the four axes as mini bars, next best action (`alvo`), telefone. Clicking a row opens Ficha for that client.
- **Ficha** — one client: identification, the four axes, 15 product chips (present/absent), six restriction flags, up to five sócios, address and contact.

Guard the Escape key on `#panorama.active` so it does not fight the three existing Escape listeners. Use `var`/`function`, no optional chaining.

- [ ] **Step 2: Verify the renderers run headlessly against a DOM stub**

Run the check written in Task 5 Step 1 — this task's output is exercised there, since the renderers need a document.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers
git commit -m "feat: add Panorama tab renderers"
```

---

### Task 5: Inject into the host file and patch the four leak points

**Files:**
- Modify: `scratchpad/caixa/interface.html` (insertions only, at four known line anchors plus four surgical patches)

**Interfaces:**
- Consumes: `pano.css`, `pano-shell.html`, `pano-core.js`, `pano-render.js`.
- Produces: a single modified `interface.html` that still parses, with Panorama reachable from the PJ detail screen.

- [ ] **Step 1: Write the injector script**

Create `scratchpad/caixa/inject.js` that reads the four module files and the host, then:
1. inserts `pano.css` inside a new `<style>` immediately before `</head>`;
2. inserts `pano-shell.html` after the `</section>` that closes `#afin` (line 1204) and before the `</div>` closing `.wrap` (line 1206);
3. inserts `<button class="btnPano" id="btnPano">📊 Panorama</button>` after the `#btnRota` button (line 1071);
4. inserts `pano-core.js` + `pano-render.js` (module wrappers stripped) inside a new `<script>` placed immediately before `</body>`, after the host's own scripts so every host global exists.

The injector must be **idempotent**: if it finds the marker `<!-- PANORAMA:BEGIN -->` it removes the previous injection first, so the task can be re-run.

- [ ] **Step 2: Patch the four leak points**

Apply, by exact string replacement against the working copy:

1. `closeAfin()` (line 2845) — add `$('#panorama')&&$('#panorama').classList.remove('active');`
2. `openCart()` (line 1980) and the `#btnBack` handler (line 1995) — add the same removal, so Panorama never renders on top of `#detail`.
3. `desconectarPlanilha()` (line 2266) — add the same removal, so logout does not leave Panorama over `#empty`.
4. `applySegButtons()` (line 1976) — add `var bp=$('#btnPano'); if(bp)bp.style.display=isPF?'none':'';` so the button is PJ-only.

Each patch must assert that its anchor string was found exactly once, and fail loudly otherwise.

- [ ] **Step 3: Verify the host still parses and nothing was lost**

Run: `cd scratchpad/caixa && node inject.js && node -e "var fs=require('fs');var a=fs.statSync('interface.original.html').size,b=fs.statSync('interface.html').size;console.log('original',a,'patched',b,'delta',b-a);if(b<=a)throw new Error('patched file did not grow');"`
Expected: a positive delta, no throw.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers
git commit -m "feat: inject Panorama into the Interface Caixa host file"
```

---

### Task 6: Browser verification

**Files:**
- Create: `scratchpad/caixa/verify.mjs`

**Interfaces:**
- Consumes: the patched `interface.html`, `synth.js`.

- [ ] **Step 1: Write the Playwright check**

Import Playwright by absolute path — `/opt/node22/lib/node_modules/playwright/index.mjs` — because the global install does not resolve from the scratchpad. Launch with `executablePath:'/opt/pw-browsers/chromium'`. Then:
1. Load the patched file over `file://`.
2. Inject the synthetic portfolio directly into the host's globals: set `DATA={'41':rows}`, `CARTS=['41']`, `current='41'`, `SEG='PJ'`, then reveal `#detail`.
3. Click `#btnPano`, assert `#panorama` has `.active`.
4. For each of the four tabs: click it, assert its container is non-empty and assert the expected element counts (5 faixa bars, 5 rating bars, 15 penetration bars, a non-empty heatmap, a ranked table with as many rows as the portfolio, a ficha with 15 product chips).
5. Assert `document.documentElement.scrollWidth <= window.innerWidth` (no horizontal page scroll).
6. Collect `pageerror` and `console.error`; assert none originate from Panorama code.
7. Screenshot each tab.

- [ ] **Step 2: Run it**

Run: `cd scratchpad/caixa && node verify.mjs`
Expected: every assertion passes, four screenshots written, zero Panorama console errors.

- [ ] **Step 3: Look at the screenshots**

Read each PNG and check for label collisions, clipped text, bars overflowing their track, and unreadable text on the dark ramp steps. Fix what the screenshots show, re-run `inject.js` and `verify.mjs` once.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers
git commit -m "test: add Panorama browser verification"
```

---

## Self-Review

**Spec coverage:** Aggregate view → Task 2 `agregado` + Task 4 Agregado tab. Cross-tabs → Task 2 `crossTab` + Task 4 Cruz tab. Ranking → Task 2 `axes`/`rankear` + Task 4 Rank tab. Ficha 360 → Task 4 Ficha tab. Integration and the four leak points → Task 5. Colour rules → Global Constraints + Task 3. Testing → Tasks 2 and 6. No spec section is unimplemented.

**Placeholder scan:** No TBD, no "handle edge cases", no "similar to Task N". Every test step carries runnable code; every command is literal.

**Type consistency:** `axes()` is named identically in Tasks 2, 4 and 6 and always returns the same eight keys. `rankear()` attaches its result as `_ax` in both the test and the Rank renderer. `faixaDe` returns the same five string values in the core, the cross-tab dimension list and the synthetic generator's band comments. Product weights appear once, in Task 2.

**Parallelism:** Tasks 1, 2 and 3 touch disjoint files and run concurrently. Task 4 needs 2 and 3. Task 5 needs 1–4. Task 6 needs 5.
