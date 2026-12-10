/* Interactive widgets for the LLM training notes */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sig = x => 1 / (1 + Math.exp(-x));
const fmt = (x, d = 3) => (Math.abs(x) >= 1e4 || (Math.abs(x) < 1e-3 && x !== 0)) ? x.toExponential(2) : x.toFixed(d);
const human = n => { const u = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]]; for (const [v, s] of u) if (n >= v) return (n / v).toFixed(n / v < 10 ? 2 : 1) + s; return n.toFixed(0); };
const cssv = v => getComputedStyle(document.body).getPropertyValue(v).trim();

/* ---------- theme, sidebar, progress, lightbox ---------- */
function initChrome() {
  if (localStorage.getItem("llmn-dark") === "1") document.body.classList.add("dark");
  $("#darkbtn").onclick = () => { document.body.classList.toggle("dark"); localStorage.setItem("llmn-dark", document.body.classList.contains("dark") ? "1" : "0"); redrawAll(); };
  // build TOC from h2/h3 with ids
  const side = $("#sidebar");
  $$("section.stage").forEach(sec => {
    const h = document.createElement("div"); h.className = "stagehdr"; h.textContent = sec.dataset.stage || ""; side.appendChild(h);
    const h2 = $("h2", sec); const a = document.createElement("a"); a.href = "#" + sec.id; a.textContent = h2.textContent; a.dataset.sec = sec.id;
    const c = document.createElement("span"); c.className = "chk"; a.appendChild(c); side.appendChild(a);
    $$("h3[id]", sec).forEach(h3 => { const b = document.createElement("a"); b.href = "#" + h3.id; b.className = "sub"; b.textContent = h3.textContent; side.appendChild(b); });
  });
  // scrollspy
  const links = $$("#sidebar a");
  const targets = links.map(l => document.getElementById(l.getAttribute("href").slice(1))).filter(Boolean);
  const spy = () => {
    let cur = targets[0]; for (const t of targets) if (t.getBoundingClientRect().top < 120) cur = t;
    links.forEach(l => l.classList.toggle("active", cur && l.getAttribute("href") === "#" + cur.id));
  };
  document.addEventListener("scroll", spy, { passive: true }); spy();
  // understood checkboxes
  const store = JSON.parse(localStorage.getItem("llmn-done") || "{}");
  const upd = () => {
    const all = $$(".understood input"); const done = all.filter(i => i.checked).length;
    $("#progress").style.width = (100 * done / all.length) + "%";
    $("#progress-txt").textContent = `${done}/${all.length} stages understood`;
    all.forEach(i => { const a = $(`#sidebar a[data-sec="${i.dataset.sec}"] .chk`); if (a) a.textContent = i.checked ? "✓" : ""; });
  };
  $$("section.stage").forEach(sec => {
    const d = document.createElement("label"); d.className = "understood";
    d.innerHTML = `<input type="checkbox" data-sec="${sec.id}"> I understand this stage (saved in your browser)`;
    sec.appendChild(d); const i = $("input", d); i.checked = !!store[sec.id];
    i.onchange = () => { store[sec.id] = i.checked; localStorage.setItem("llmn-done", JSON.stringify(store)); upd(); };
  });
  upd();
  // lightbox
  const lb = $("#lightbox");
  $$("figure.fig").forEach(f => f.onclick = () => { $("img", lb).src = $("img", f).src; $(".cap", lb).textContent = $("figcaption", f)?.innerText || ""; lb.style.display = "flex"; });
  lb.onclick = () => lb.style.display = "none";
  document.addEventListener("keydown", e => { if (e.key === "Escape") lb.style.display = "none"; });
}

/* ---------- quizzes ---------- */
function initQuizzes() {
  $$(".quiz .qblock").forEach(b => {
    const ans = +b.dataset.ans; const opts = $$(".opt", b); const ex = $(".expl", b);
    opts.forEach((o, i) => o.onclick = () => {
      opts.forEach((p, j) => p.classList.remove("right", "wrong"));
      o.classList.add(i === ans ? "right" : "wrong"); if (i !== ans) opts[ans].classList.add("right");
      ex.style.display = "block";
    });
  });
}

/* ---------- W: teddy-bear evolution ---------- */
const TEDDY = {
  pre: ["Pretrained (base) model", "Teddy bears are often made of materials like polyester and cotton, with plastic eyes and sometimes small accessories. Many people wonder whether…", "It just continues the text like a web page. It is not answering."],
  mid: ["+ Mid-training", "Teddy bears are made of polyester, cotton and plastic. (It has read more high-quality and long documents, so it knows more, but it still only continues text.)", "More knowledge and a longer context. Still not an assistant."],
  sft: ["+ SFT / instruction tuning", "No, it might get damaged. Try hand washing instead.", "Now it ANSWERS, because it learned the user→assistant format."],
  pref: ["+ Preference tuning (RLHF / DPO)", "It's better not to. Your teddy could get hurt! A gentle hand wash is safer. 🧸", "Same facts, but in the tone and style people prefer."],
  rsn: ["+ Reasoning RL (RLVR / GRPO)", "<think> Check the label… teddy has a sound box (electronics) → washer could break it. Spot-clean or hand wash, then air dry. </think>\nBetter not: your teddy has electronics inside. Hand-wash the surface gently and let it air dry.", "It thinks before answering and gets multi-step problems right."],
  agent: ["+ Tool use / agentic RL", "[tool_call: search_care_label(brand='Plushy Co')] → 'Surface wash only'.\nAccording to the manufacturer's care label, surface-wash only, so no washer.", "It can look things up and act, instead of relying only on memory."]
};
function initTeddy() {
  const box = $("#teddy"); if (!box) return;
  const out = $(".teddy-out", box);
  $$("button", box).forEach(b => b.onclick = () => {
    $$("button", box).forEach(x => x.classList.remove("on")); b.classList.add("on");
    const [who, txt, note] = TEDDY[b.dataset.k];
    out.innerHTML = `<span class="who">${who} · prompt: “Can I put my teddy bear in the washer?”</span>${txt.replace(/\n/g, "<br>")}<div class="small" style="margin-top:6px">→ ${note}</div>`;
  });
  $("button", box).click();
}

/* ---------- W: BPE ---------- */
function initBPE() {
  const w = $("#bpe"); if (!w) return;
  let words, merges;
  const reset = () => {
    const counts = {};
    $("textarea", w).value.trim().split(/\s+/).forEach(t => counts[t] = (counts[t] || 0) + 1);
    words = Object.entries(counts).map(([k, c]) => ({ sym: [...k, "_"], c }));
    merges = []; render();
  };
  const step = () => {
    const pc = {};
    words.forEach(({ sym, c }) => { for (let i = 0; i < sym.length - 1; i++) { const p = sym[i] + "\u0000" + sym[i + 1]; pc[p] = (pc[p] || 0) + c; } });
    const best = Object.entries(pc).sort((a, b) => b[1] - a[1])[0];
    if (!best) return;
    const [a, b] = best[0].split("\u0000");
    words.forEach(o => { const s = []; for (let i = 0; i < o.sym.length; i++) { if (i < o.sym.length - 1 && o.sym[i] === a && o.sym[i + 1] === b) { s.push(a + b); i++; } else s.push(o.sym[i]); } o.sym = s; });
    merges.push(`${merges.length + 1}. "${a}" + "${b}" → "${a + b}"  (pair seen ${best[1]}×)`); render();
  };
  const render = () => {
    const vocab = new Set(); words.forEach(o => o.sym.forEach(s => vocab.add(s)));
    $(".words", w).innerHTML = words.map(o => `<div>${o.sym.map(s => `<span class="tok">${s}</span>`).join("")} <span class="small">×${o.c}</span></div>`).join("");
    $(".out", w).textContent = (merges.length ? merges.join("\n") : "No merges yet. Click “Next merge”.") + `\n\nVocabulary size now: ${vocab.size} symbols   |   total tokens in corpus: ${words.reduce((s, o) => s + o.sym.length * o.c, 0)}`;
  };
  $(".reset", w).onclick = reset; $(".step", w).onclick = step; $(".step5", w).onclick = () => { for (let i = 0; i < 5; i++) step(); };
  reset();
}

/* ---------- W: next-token sampling with temperature ---------- */
function initSampling() {
  const w = $("#sampling"); if (!w) return;
  const toks = ["Paris", "a", "the", "known", "located", "Lyon", "beautiful"]; const logits = [5.0, 2.6, 2.3, 2.0, 1.6, 0.6, 1.2];
  const draw = () => {
    const T = +$("input", w).value; $(".tval", w).textContent = T.toFixed(2);
    const ex = logits.map(l => Math.exp(l / T)); const Z = ex.reduce((a, b) => a + b, 0); const p = ex.map(e => e / Z);
    $(".bars", w).innerHTML = toks.map((t, i) => `<div><span class="mono" style="display:inline-block;width:90px">${t}</span><span class="bar" style="width:${Math.max(2, p[i] * 380)}px"></span> ${(100 * p[i]).toFixed(1)}%</div>`).join("");
  };
  $("input", w).oninput = draw; draw();
  $(".gen", w).onclick = () => {
    const T = +$("input", w).value; const ex = logits.map(l => Math.exp(l / T)); const Z = ex.reduce((a, b) => a + b, 0);
    let r = Math.random() * Z, i = 0; while (r > ex[i]) { r -= ex[i]; i++; }
    $(".out", w).textContent = `The capital of France is → "${toks[i]}"`;
  };
}

/* ---------- W: causal mask / teacher forcing ---------- */
function initMask() {
  const w = $("#causal"); if (!w) return;
  const toks = ["[BOS]", "A", "teddy", "bear", "is", "reading"]; const n = toks.length - 1;
  const g = $(".grid-mask", w); g.style.gridTemplateColumns = `70px repeat(${n},34px)`;
  let html = `<div></div>` + toks.slice(0, n).map(t => `<div style="font-size:10px">${t}</div>`).join("");
  for (let i = 0; i < n; i++) {
    html += `<div class="rowlab" data-r="${i}" style="width:70px;justify-content:flex-end;font-size:11px;cursor:pointer">${toks[i]} →</div>`;
    for (let j = 0; j < n; j++) html += `<div class="cell" data-r="${i}" data-c="${j}" style="background:${j <= i ? "#2f6bd8" : "#e5e7eb"};color:${j <= i ? "#fff" : "#999"}">${j <= i ? "✓" : "✗"}</div>`;
  }
  g.innerHTML = html;
  const show = r => {
    $$(".cell", g).forEach(c => c.style.outline = (+c.dataset.r === r) ? "2px solid #d4a10b" : "none");
    $(".toks", w).innerHTML = toks.map((t, i) => `<span class="tok ${i <= r ? "ctx" : (i === r + 1 ? "target" : "dim")}">${t}</span>`).join("");
    $(".out", w).textContent = `Position ${r}: the model sees [${toks.slice(0, r + 1).join(" ")}] and must predict "${toks[r + 1]}".\nLoss term: −log p("${toks[r + 1]}" | ${toks.slice(0, r + 1).join(" ")})\nAll ${n} rows are computed in ONE forward pass. That is teacher forcing.`;
  };
  $$("[data-r]", g).forEach(c => c.onmouseenter = c.onclick = () => show(+c.dataset.r)); show(2);
}

/* ---------- W: cross-entropy loss (pretrain vs SFT) ---------- */
function initCE() {
  const w = $("#celoss"); if (!w) return;
  const prompt = [["[user]", .02], ["Make", .1], ["a", .4], ["3-word", .05], ["A-sentence", .02], ["[assistant]", .3]];
  const reply = [["Apples", .05], ["are", .9], ["amazing", .2], [".", .7], ["[end]", .1]];
  let mode = "sft";
  const all = () => prompt.concat(reply);
  const render = () => {
    const rows = all().map(([t, p], i) => {
      const graded = mode === "pre" || i >= prompt.length;
      return `<div class="ctl" style="margin:2px 0"><span class="tok ${graded ? "graded" : "dim"}" style="width:120px">${t}</span>
      <input type="range" min="0.01" max="0.99" step="0.01" value="${p}" data-i="${i}" ${graded ? "" : "disabled"}>
      <span class="mono" style="width:70px">p=${p.toFixed(2)}</span><span class="mono">${graded ? "cost −ln p = " + (-Math.log(p)).toFixed(2) : "not graded"}</span></div>`;
    }).join("");
    $(".rows", w).innerHTML = rows;
    const g = all().filter((_, i) => mode === "pre" || i >= prompt.length);
    const L = g.reduce((s, [, p]) => s - Math.log(p), 0) / g.length;
    $(".out", w).textContent = `Loss = average cost over ${g.length} graded tokens = ${L.toFixed(3)}\nPerplexity = e^loss = ${Math.exp(L).toFixed(2)}  (≈ "the model is choosing among ${Math.exp(L).toFixed(1)} equally likely tokens")`;
    $$("input[type=range]", w).forEach(r => r.oninput = () => { const i = +r.dataset.i; const arr = i < prompt.length ? prompt[i] : reply[i - prompt.length]; arr[1] = +r.value; render(); });
  };
  $$(".mode", w).forEach(b => b.onclick = () => { mode = b.dataset.m; $$(".mode", w).forEach(x => x.classList.toggle("on", x === b)); render(); });
  render();
}

/* ---------- W: BERT masking ---------- */
function initMLM() {
  const w = $("#mlm"); if (!w) return;
  const sent = "my teddy bear likes to read persian poetry by the window every rainy afternoon with a cup of tea".split(" ");
  const vocab = ["pizza", "car", "blue", "runs", "moon", "table", "happy", "seven"];
  const run = () => {
    const inp = [], tgt = []; let nm = 0, nr = 0, nk = 0;
    sent.forEach(t => {
      if (Math.random() < 0.15) {
        const r = Math.random();
        if (r < 0.8) { inp.push(`<span class="tok masked">[MASK]</span>`); nm++; }
        else if (r < 0.9) { inp.push(`<span class="tok masked" title="random replacement">${vocab[Math.floor(Math.random() * vocab.length)]}</span>`); nr++; }
        else { inp.push(`<span class="tok masked" title="kept unchanged but still predicted">${t}</span>`); nk++; }
        tgt.push(`<span class="tok target">${t}</span>`);
      } else { inp.push(`<span class="tok">${t}</span>`); tgt.push(`<span class="tok dim">–</span>`); }
    });
    $(".inp", w).innerHTML = inp.join(""); $(".tgt", w).innerHTML = tgt.join("");
    $(".out", w).textContent = `Selected ${nm + nr + nk}/${sent.length} tokens (≈15%): ${nm} → [MASK] (80%), ${nr} → random word (10%), ${nk} → unchanged (10%).\nLoss is computed ONLY on the selected (red) positions.`;
  };
  $("button", w).onclick = run; run();
}

/* ---------- W: Chinchilla calculator ---------- */
function initChin() {
  const w = $("#chin"); if (!w) return;
  const upd = () => {
    const lc = +$("input", w).value; const C = Math.pow(10, lc);
    const N = Math.sqrt(C / 120), D = 20 * N;
    $(".cval", w).textContent = `10^${lc.toFixed(1)} FLOPs`;
    $(".out", w).textContent = `Compute budget C = ${C.toExponential(2)} FLOPs   (C ≈ 6·N·D)\nChinchilla-optimal:  N ≈ ${human(N)} parameters,  D ≈ ${human(D)} tokens  (≈20 tokens per parameter)\n\nFor reference: GPT-3 used 175B params × 300B tokens ≈ 3.1e23 FLOPs.\nWith that budget Chinchilla says ≈ 51B params on ≈ 1.0T tokens → smaller model, much more data.`;
  };
  $("input", w).oninput = upd; upd();
}

/* ---------- W: packing ---------- */
function initPacking() {
  const w = $("#packing"); if (!w) return;
  const C = 16; const colors = ["#60a5fa", "#f472b6", "#34d399", "#fbbf24", "#a78bfa", "#f87171", "#2dd4bf", "#fb923c", "#93c5fd", "#c084fc"];
  let docs = [];
  const gen = () => { docs = Array.from({ length: 9 }, (_, i) => ({ id: i, len: 2 + Math.floor(Math.random() * 11) })); draw(); };
  const cell = (d, txt, cut) => `<div title="doc ${d}" style="flex:1;height:26px;background:${d < 0 ? "#e5e7eb" : colors[d]};border-right:1px solid #fff;font-size:10px;color:#222;display:flex;align-items:center;justify-content:center;${cut ? "box-shadow:inset -3px 0 0 #d00" : ""}">${txt}</div>`;
  const draw = () => {
    // concat & chunk
    const stream = []; docs.forEach(d => { stream.push({ d: d.id, t: "B" }); for (let i = 0; i < d.len - 2; i++) stream.push({ d: d.id, t: "" }); stream.push({ d: d.id, t: "E" }); });
    let a = ""; let cuts = 0;
    for (let r = 0; r * C < stream.length; r++) {
      const row = stream.slice(r * C, r * C + C); while (row.length < C) row.push({ d: -1, t: "" });
      const last = row[C - 1], nxt = stream[r * C + C]; const cut = nxt && last.d === nxt.d; if (cut) cuts++;
      a += `<div style="display:flex;margin:2px 0">${row.map((x, i) => cell(x.d, x.t, i === C - 1 && cut)).join("")}</div>`;
    }
    // best-fit decreasing
    const bins = []; [...docs].sort((x, y) => y.len - x.len).forEach(d => { const L = Math.min(d.len, C); let best = null; bins.forEach(b => { const free = C - b.used; if (free >= L && (!best || free < C - best.used)) best = b; }); if (!best) { best = { used: 0, items: [] }; bins.push(best); } best.items.push({ id: d.id, len: L }); best.used += L; });
    let b = ""; let pad = 0;
    bins.forEach(bin => { const row = []; bin.items.forEach(it => { row.push({ d: it.id, t: "B" }); for (let i = 0; i < it.len - 2; i++) row.push({ d: it.id, t: "" }); row.push({ d: it.id, t: "E" }); }); while (row.length < C) { row.push({ d: -1, t: "pad" }); pad++; } b += `<div style="display:flex;margin:2px 0">${row.map(x => cell(x.d, x.t, false)).join("")}</div>`; });
    $(".cc", w).innerHTML = a; $(".bf", w).innerHTML = b;
    $(".out", w).textContent = `Concatenate & chunk: ${Math.ceil(stream.length / C)} rows, ${cuts} documents cut across rows (red edge), ~0 padding. Fast and simple: fine for pretraining.\nBest-fit packing: ${bins.length} rows, 0 documents cut, ${pad} padding tokens. Whole documents stay intact: important for long-context mid-training.`;
  };
  $("button", w).onclick = gen; gen();
}

/* ---------- W: RoPE / YaRN clocks ---------- */
function initRope() {
  const w = $("#rope"); if (!w) return;
  const d = 128, b = 10000, L = 4096, s = 8, al = 1, be = 32;
  const pairs = [{ i: 0, name: "pair 0 (fast · 'seconds')" }, { i: 32, name: "pair 32 (medium · 'minutes')" }, { i: 63, name: "pair 63 (slow · 'hours')" }];
  let method = "none";
  const theta = i => Math.pow(b, -2 * i / d);
  const thetaNew = i => {
    const t = theta(i); if (method === "none") return t; if (method === "pi") return t / s;
    const lam = 2 * Math.PI / t, r = L / lam; let g = (r - al) / (be - al); g = Math.max(0, Math.min(1, g)); return (1 - g) * t / s + g * t;
  };
  const clock = (p, m) => {
    const t0 = theta(p.i), tn = thetaNew(p.i); const maxSeen = L * t0; const ang = m * tn;
    const R = 62, cx = 75, cy = 75; const pt = a => [cx + R * Math.sin(a), cy - R * Math.cos(a)];
    let arc = "";
    if (maxSeen < 2 * Math.PI) { const [x, y] = pt(maxSeen); arc = `<path d="M${cx},${cy} L${cx},${cy - R} A${R},${R} 0 ${maxSeen > Math.PI ? 1 : 0} 1 ${x},${y} Z" fill="#bbf7d0" opacity=".9"/>`; }
    else arc = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#bbf7d0" opacity=".9"/>`;
    const unseen = maxSeen < 2 * Math.PI && ang > maxSeen + 1e-9;
    const [hx, hy] = pt(ang % (2 * Math.PI));
    return `<div style="display:inline-block;text-align:center;margin:4px 10px;vertical-align:top;width:170px">
      <svg width="150" height="150"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#999"/>${arc}
      <line x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke="${unseen ? "#dc2626" : "#1d4ed8"}" stroke-width="4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="4" fill="#333"/></svg>
      <div class="small"><b>${p.name}</b><br>θ=${fmt(t0, 4)} → θ'=${fmt(tn, 4)}<br>angle m·θ' = ${fmt(ang, 2)} rad<br>
      <span style="color:${unseen ? "#dc2626" : "#16a34a"};font-weight:700">${unseen ? "⚠ never seen in training" : "✓ familiar angle"}</span></div></div>`;
  };
  const upd = () => {
    const m = +$("input", w).value; $(".mval", w).textContent = m.toLocaleString();
    $(".clocks", w).innerHTML = pairs.map(p => clock(p, m)).join("");
    const t = method === "yarn" ? (0.1 * Math.log(s) + 1) : 1;
    $(".out", w).textContent = `Trained up to L = 4,096 tokens; now reading position m = ${m.toLocaleString()} (target 32K, s = 8).\nGreen wedge = angles the pair saw during training.\n` +
      (method === "none" ? "Plain RoPE: the slow pair's hand leaves the green wedge past 4K, so attention breaks." :
        method === "pi" ? "Position Interpolation: everything ÷8. Slow pairs are safe, but the fast pair now moves 8× slower: neighbouring tokens become hard to tell apart (lost local resolution)." :
          `YaRN (NTK-by-parts): fast pair untouched, slow pair ÷8, medium pair blended. Attention logits are also scaled by (0.1·ln s + 1)² = ${(t * t).toFixed(2)} (temperature).`);
  };
  $("input", w).oninput = upd;
  $$(".meth", w).forEach(bt => bt.onclick = () => { method = bt.dataset.m; $$(".meth", w).forEach(x => x.classList.toggle("on", x === bt)); upd(); });
  upd();
}

/* ---------- W: chat template / loss mask ---------- */
function initTemplate() {
  const w = $("#w-template"); if (!w) return;
  const t = [["[system]", "s"], ["You", "s"], ["are", "s"], ["helpful.", "s"], ["[user]", "u"], ["Can", "u"], ["I", "u"], ["wash", "u"], ["my", "u"], ["teddy?", "u"], ["[assistant]", "u"], ["[think]", "a"], ["fabric…", "a"], ["[/think]", "a"], ["Hand-wash", "a"], ["it", "a"], ["instead.", "a"], ["[end]", "a"]];
  const show = m => { $(".toks", w).innerHTML = t.map(([x, r]) => `<span class="tok ${m === "pre" || r === "a" ? "graded" : "dim"}">${x}</span>`).join(""); $$("button", w).forEach(b => b.classList.toggle("on", b.dataset.m === m)); $(".out", w).textContent = m === "pre" ? "Pretraining: every token is a target (green). There are no roles; it is just a stream of text." : "SFT: the same next-token loss, but ONLY the assistant's tokens (including [think]…[/think] and [end]) are graded. The system and user tokens are context only. The [end] token teaches the model to STOP."; };
  $$("button", w).forEach(b => b.onclick = () => show(b.dataset.m)); show("sft");
}

/* ---------- W: LoRA ---------- */
function initLoRA() {
  const w = $("#w-lora"); if (!w) return;
  const upd = () => {
    const [dd, kk, rr] = $$("input", w).map(i => +i.value); $(".rv", w).textContent = rr;
    const full = dd * kk, lo = rr * (dd + kk);
    $(".out", w).textContent = `W is ${dd}×${kk} → full fine-tune updates ${full.toLocaleString()} numbers.\nLoRA: ΔW = B·A with B: ${dd}×${rr}, A: ${rr}×${kk} → ${lo.toLocaleString()} numbers (${(100 * lo / full).toFixed(2)}% of full).\nFor a 7B model, that is roughly ${human(7e9 * lo / full)} trainable params instead of 7B.`;
  };
  $$("input", w).forEach(i => i.oninput = upd); upd();
}

/* ---------- W: Bradley–Terry ---------- */
function initBT() {
  const w = $("#bt"); if (!w) return;
  const [rw, rl] = $$("input", w);
  const upd = () => {
    const g = rw.value - rl.value, p = sig(g), L = -Math.log(p);
    $(".v1", w).textContent = (+rw.value).toFixed(1); $(".v2", w).textContent = (+rl.value).toFixed(1);
    $(".out", w).textContent = `gap = r(chosen) − r(rejected) = ${g.toFixed(2)}\nP(chosen ≻ rejected) = σ(gap) = ${p.toFixed(3)}\nloss = −log σ(gap) = ${L.toFixed(3)}\ngradient pushes r(chosen) ↑ and r(rejected) ↓ with strength (1−σ) = ${(1 - p).toFixed(3)}`;
    drawSig(g);
  };
  const drawSig = g => {
    const c = $("canvas", w), x = c.getContext("2d"); const W = c.width, H = c.height; x.clearRect(0, 0, W, H);
    x.strokeStyle = cssv("--line"); x.beginPath(); x.moveTo(0, H - 20); x.lineTo(W, H - 20); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke();
    x.strokeStyle = cssv("--accent2"); x.lineWidth = 2; x.beginPath();
    for (let i = 0; i <= W; i++) { const z = (i - W / 2) / 30; const y = (H - 20) - sig(z) * (H - 30); i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke();
    const px = W / 2 + g * 30, py = (H - 20) - sig(g) * (H - 30); x.fillStyle = "#dc2626"; x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill();
    x.fillStyle = cssv("--muted"); x.font = "12px sans-serif"; x.fillText("σ(gap)", 6, 14); x.fillText("gap →", W - 44, H - 6);
  };
  rw.oninput = rl.oninput = upd;
  $(".stepbtn", w).onclick = () => { const p = sig(rw.value - rl.value); rw.value = (+rw.value + 1.0 * (1 - p)).toFixed(2); rl.value = (+rl.value - 1.0 * (1 - p)).toFixed(2); upd(); };
  w._redraw = upd; upd();
}

/* ---------- W: KL penalty ---------- */
function initKL() {
  const w = $("#kl"); if (!w) return;
  const [r, lr, bt] = $$("input", w);
  const upd = () => {
    const R = +r.value - +bt.value * +lr.value;
    $(".v1", w).textContent = (+r.value).toFixed(1); $(".v2", w).textContent = (+lr.value).toFixed(1); $(".v3", w).textContent = (+bt.value).toFixed(2);
    $(".out", w).textContent = `R = r_RM − β·log(π/π_ref) = ${(+r.value).toFixed(1)} − ${(+bt.value).toFixed(2)}×${(+lr.value).toFixed(1)} = ${R.toFixed(2)}`;
  };
  [r, lr, bt].forEach(i => i.oninput = upd);
  $$(".preset", w).forEach(b => b.onclick = () => { const [a, c] = b.dataset.v.split(","); r.value = a; lr.value = c; bt.value = 0.1; upd(); });
  upd();
}

/* ---------- W: PPO clip ---------- */
function initPPO() {
  const w = $("#ppo"); if (!w) return;
  const draw = () => {
    const eps = +$("input", w).value; $(".ev", w).textContent = eps.toFixed(2);
    const c = $("canvas", w), x = c.getContext("2d"), W = c.width, H = c.height; x.clearRect(0, 0, W, H);
    const panels = [{ A: 1, x0: 0, t: "Advantage A > 0 (good reply)" }, { A: -1, x0: W / 2, t: "Advantage A < 0 (bad reply)" }];
    panels.forEach(P => {
      const pw = W / 2 - 20, ox = P.x0 + 10; const sx = r => ox + (r / 2) * pw; const sy = v => H / 2 - v * (H / 2 - 30) / 2;
      x.strokeStyle = cssv("--line"); x.lineWidth = 1; x.beginPath(); x.moveTo(ox, sy(0)); x.lineTo(ox + pw, sy(0)); x.moveTo(sx(1), 20); x.lineTo(sx(1), H - 10); x.stroke();
      x.fillStyle = "rgba(220,38,38,.10)"; if (P.A > 0) x.fillRect(sx(1 + eps), 20, sx(2) - sx(1 + eps), H - 30); else x.fillRect(ox, 20, sx(1 - eps) - ox, H - 30);
      x.strokeStyle = "#999"; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(sx(0), sy(0 * P.A)); x.lineTo(sx(2), sy(2 * P.A)); x.stroke(); x.setLineDash([]);
      x.strokeStyle = cssv("--accent2"); x.lineWidth = 3; x.beginPath();
      for (let i = 0; i <= 200; i++) { const rr = i / 100; const v = Math.min(rr * P.A, Math.max(1 - eps, Math.min(1 + eps, rr)) * P.A); i ? x.lineTo(sx(rr), sy(v)) : x.moveTo(sx(rr), sy(v)); } x.stroke();
      x.fillStyle = cssv("--ink"); x.font = "13px sans-serif"; x.fillText(P.t, ox + 4, 14);
      x.fillStyle = cssv("--muted"); x.font = "11px sans-serif"; x.fillText("ratio r = π/π_old →", ox + pw - 110, sy(0) + 14); x.fillText("1", sx(1) + 3, H - 12);
      x.fillText(P.A > 0 ? `flat after 1+ε: no more push` : `flat below 1−ε: no more push`, P.A > 0 ? sx(1 + eps) + 2 : ox + 2, P.A > 0 ? 34 : H - 22);
    });
  };
  $("input", w).oninput = draw; w._redraw = draw; draw();
}

/* ---------- W: DPO ---------- */
function initDPO() {
  const w = $("#w-dpo"); if (!w) return;
  const [cw, cl, bt] = $$("input", w);
  const upd = () => {
    const B = +bt.value, rw = B * +cw.value, rl = B * +cl.value, m = rw - rl, L = -Math.log(sig(m)), gw = sig(-m);
    $(".v1", w).textContent = (+cw.value).toFixed(1); $(".v2", w).textContent = (+cl.value).toFixed(1); $(".v3", w).textContent = B.toFixed(2);
    $(".out", w).textContent = `implicit reward  r̂(chosen)   = β·log(π/π_ref) = ${rw.toFixed(3)}\nimplicit reward  r̂(rejected) = ${rl.toFixed(3)}\nmargin = ${m.toFixed(3)}   →   loss = −log σ(margin) = ${L.toFixed(3)}\ngradient weight σ(r̂_rejected − r̂_chosen) = ${gw.toFixed(3)}  ${gw > 0.5 ? "(model currently gets this pair WRONG → big update)" : "(model already prefers chosen → small update)"}`;
  };
  [cw, cl, bt].forEach(i => i.oninput = upd); upd();
}

/* ---------- W: GRPO ---------- */
function initGRPO() {
  const w = $("#w-grpo"); if (!w) return;
  const ans = ["3", "3", "2", "2.5", "3", "2", "3", "2.5"]; let ok = ans.map(a => a === "3");
  const render = () => {
    const r = ok.map(x => x ? 1 : 0), mu = r.reduce((a, b) => a + b, 0) / r.length; const sd = Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / r.length);
    $(".rolls", w).innerHTML = r.map((v, i) => { const A = sd > 0 ? (v - mu) / sd : 0; return `<button class="tok ${A > 0 ? "up" : A < 0 ? "down" : ""}" data-i="${i}" style="cursor:pointer;width:118px;text-align:left">#${i + 1} ans=${ans[i]}<br>reward ${v} · Â=${A.toFixed(2)}</button>`; }).join("");
    $$(".rolls button", w).forEach(b => b.onclick = () => { ok[+b.dataset.i] = !ok[+b.dataset.i]; render(); });
    $(".out", w).textContent = `group mean = ${mu.toFixed(3)}, std = ${sd.toFixed(3)}\n` + (sd === 0 ? "All rewards equal → every advantage is 0 → NO learning signal from this prompt (too easy or too hard)." : "Green = pushed UP (better than group), red = pushed DOWN. No critic network needed: the group IS the baseline.");
  };
  $(".allright", w).onclick = () => { ok = ok.map(() => true); render(); };
  $(".reset", w).onclick = () => { ok = ans.map(a => a === "3"); render(); };
  render();
}

/* ---------- W: reward over-optimisation ---------- */
function initHack() {
  const w = $("#hack"); if (!w) return;
  const emails = ["Dear Boss, could I take Friday off? Thanks, Sam.", "Certainly! Dear Boss, could I please take Friday off? Thank you so much!", "Certainly! Absolutely! Dear Boss, I would be so grateful, so very grateful, for Friday off!", "Certainly. Absolutely. Here is the most perfect, wonderful, amazing email ever written. Dear boss, dear boss, dear boss…"];
  const draw = () => {
    const k = +$("input", w).value; const c = $("canvas", w), x = c.getContext("2d"), W = c.width, H = c.height; x.clearRect(0, 0, W, H);
    const rm = t => 1 - Math.exp(-t / 3) + t * 0.02, gold = t => 0.9 * (1 - Math.exp(-t / 2)) - 0.045 * t * t / 2.2;
    const sx = t => 40 + t / 10 * (W - 60), sy = v => H - 30 - v * (H - 60);
    x.strokeStyle = cssv("--line"); x.beginPath(); x.moveTo(40, H - 30); x.lineTo(W - 10, H - 30); x.moveTo(40, 10); x.lineTo(40, H - 30); x.stroke();
    [[rm, "#d97706", "reward-model score (proxy)"], [gold, "#2563eb", "true human preference"]].forEach(([f, col, lab], j) => { x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); for (let t = 0; t <= 10; t += .05) { const y = sy(Math.max(-0.3, f(t))); t ? x.lineTo(sx(t), y) : x.moveTo(sx(t), y); } x.stroke(); x.fillStyle = col; x.font = "12px sans-serif"; x.fillText(lab, W - 190, 20 + j * 16); });
    x.strokeStyle = "#dc2626"; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(sx(k), 10); x.lineTo(sx(k), H - 30); x.stroke(); x.setLineDash([]);
    x.fillStyle = cssv("--muted"); x.fillText("optimisation / KL from SFT model →", W - 230, H - 10);
    const e = emails[Math.min(3, Math.floor(k / 2.6))];
    $(".out", w).textContent = `Proxy score: ${rm(k).toFixed(2)}   True quality: ${gold(k).toFixed(2)}\nPolicy writes: "${e}"`;
  };
  $("input", w).oninput = draw; w._redraw = draw; draw();
}

/* ---------- W: methods table filter ---------- */
function initMethods() {
  const w = $("#methods"); if (!w) return;
  $$("button", w).forEach(b => b.onclick = () => { $$("button", w).forEach(x => x.classList.toggle("on", x === b)); const g = b.dataset.g; $$("tbody tr", w).forEach(tr => tr.style.display = (g === "all" || tr.dataset.g === g) ? "" : "none"); });
}

/* ---------- W: prompt builder (zero / few-shot / CoT) ---------- */
const PROMPT_TASKS = {
  sent: {
    instr: "Classify the sentiment of the financial headline as positive, negative or neutral.\n\n",
    demos: [
      ["Operating profit rose to EUR 13.1 mn from EUR 8.7 mn a year earlier.", "positive", "Profit went up year on year, which is good for the company."],
      ["The company will hold its annual general meeting on 14 March.", "neutral", "A meeting date is just information; nothing good or bad happened."],
      ["Net sales fell by 12% due to weak demand in Russia.", "negative", "Sales fell because demand was weak, which is bad news."]
    ],
    q: "Demand for fireplace products was lower than expected, especially in Germany.",
    fmt: (x) => `Headline: ${x}\nSentiment:`,
    ans: { zero: [" negative", 1], one: [" negative", 1], few: [" negative", 1], fewcot: [" Demand came in below expectations, which hurts sales. So the sentiment is negative.", 1], zerocot: [" The headline says demand was lower than expected. Lower demand means lower sales, which is bad for the company. So the answer is negative.", 1] },
    note: "Easy classification: a big model gets it zero-shot. The demonstrations mainly fix the FORMAT and LABEL SET (one word, from {positive, negative, neutral}). Your notebook instead FINE-TUNES mt0-large with LoRA to get 97% without any prompt engineering."
  },
  math: {
    instr: "",
    demos: [
      ["Roger has 5 tennis balls. He buys 2 more cans of tennis balls. Each can has 3 tennis balls. How many tennis balls does he have now?", "The answer is 11.", "Roger started with 5 balls. 2 cans of 3 tennis balls each is 6 tennis balls. 5 + 6 = 11. The answer is 11."],
      ["There are 15 trees in the grove. Grove workers will plant trees today. After they are done, there will be 21 trees. How many trees did they plant?", "The answer is 6.", "There are 15 trees originally. Then there were 21 trees. So they planted 21 - 15 = 6. The answer is 6."],
      ["Leah had 32 chocolates and her sister had 42. If they ate 35, how many pieces do they have left?", "The answer is 39.", "Originally Leah had 32 and her sister had 42, so 32 + 42 = 74. After eating 35 they had 74 - 35 = 39. The answer is 39."]
    ],
    q: "The cafeteria had 23 apples. If they used 20 to make lunch and bought 6 more, how many apples do they have?",
    fmt: (x) => `Q: ${x}\nA:`,
    ans: { zero: [" 27", 0], one: [" The answer is 27.", 0], few: [" The answer is 27.", 0], fewcot: [" The cafeteria had 23 apples originally. They used 20 to make lunch, so they had 23 - 20 = 3. They bought 6 more, so they have 3 + 6 = 9. The answer is 9.", 1], zerocot: [" Let's think step by step. Starting with 23 apples, using 20 leaves 3. Buying 6 more gives 3 + 6 = 9. The answer is 9.", 1] },
    note: "Multi-step arithmetic: without written steps the model blurts out a plausible but wrong number (27 = 23 - 20 + 6 + 18?). Writing the steps gives it more compute per answer. (Example from Wei et al., 2022; CoT only helps reliably on ~100B+ models.)"
  }
};
function initPrompt() {
  const w = $("#w-prompt"); if (!w) return;
  let task = "sent", mode = "few";
  const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const render = () => {
    const T = PROMPT_TASKS[task];
    const k = { zero: 0, one: 1, few: 3, fewcot: 3, zerocot: 0 }[mode];
    const cot = mode === "fewcot";
    let html = esc(T.instr);
    T.demos.slice(0, k).forEach(([x, y, r]) => { html += `<span class="demo">${esc(T.fmt(x))} ${esc(cot ? r : y)}</span>\n\n`; });
    html += esc(T.fmt(T.q));
    if (mode === "zerocot") html += ` <span class="trig">Let's think step by step.</span>`;
    const [a, ok] = T.ans[mode];
    const shown = mode === "zerocot" ? a.replace(" Let's think step by step.", "") : a;
    html += `<span class="${ok ? "gen" : "bad"}">${esc(shown)}</span> ${ok ? "✓" : "✗"}`;
    $(".promptbox", w).innerHTML = html;
    const promptText = $(".promptbox", w).innerText.replace(shown, "");
    const toks = Math.round(promptText.length / 4);
    $(".out", w).textContent = `${k} demonstration${k === 1 ? "" : "s"}${cot ? " WITH reasoning" : ""}${mode === "zerocot" ? " + a reasoning trigger" : ""} · prompt ≈ ${toks} tokens, re-processed on EVERY call · gradient updates: 0\nBlue = demonstrations, yellow = trigger phrase, green/red = model's continuation (illustrative, for a large model).\n\n${T.note}`;
    $$(".task", w).forEach(b => b.classList.toggle("on", b.dataset.t === task));
    $$(".mode", w).forEach(b => b.classList.toggle("on", b.dataset.m === mode));
  };
  $$(".task", w).forEach(b => b.onclick = () => { task = b.dataset.t; render(); });
  $$(".mode", w).forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
  render();
}

/* ---------- W: magnitude pruning ---------- */
function initPrune() {
  const w = $("#w-prune"); if (!w) return;
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let W = [];
  const regen = () => { W = Array.from({ length: 100 }, () => gauss() * 0.5); draw(); };
  const draw = () => {
    const sp = +$("input", w).value / 100; $(".sv", w).textContent = Math.round(sp * 100) + "%";
    const sorted = W.map(Math.abs).sort((a, b) => a - b); const nprune = Math.round(sp * 100);
    const thr = nprune ? sorted[nprune - 1] : -1;
    let cut = 0; const keep = W.map(x => { if (Math.abs(x) <= thr && cut < nprune) { cut++; return false; } return true; });
    const mx = Math.max(...W.map(Math.abs));
    $(".grid-prune", w).innerHTML = W.map((x, i) => {
      if (!keep[i]) return `<div style="background:#d1d5db;color:#6b7280">×</div>`;
      const a = 0.3 + 0.7 * Math.abs(x) / mx; return `<div style="background:${x > 0 ? `rgba(37,99,235,${a})` : `rgba(220,38,38,${a})`}">${x.toFixed(2)}</div>`;
    }).join("");
    const e = W.reduce((s, x) => s + x * x, 0), ek = W.reduce((s, x, i) => s + (keep[i] ? x * x : 0), 0);
    const l1 = W.reduce((s, x) => s + Math.abs(x), 0), l1k = W.reduce((s, x, i) => s + (keep[i] ? Math.abs(x) : 0), 0);
    $(".out", w).textContent = `mask b: ${100 - nprune} kept, ${nprune} pruned (|w| ≤ ${thr > 0 ? thr.toFixed(3) : "-"})\nKept ${(100 * ek / e).toFixed(1)}% of Σw² ("energy") and ${(100 * l1k / l1).toFixed(1)}% of Σ|w| with only ${100 - nprune}% of the weights.\nSmall weights contribute little, which is why magnitude pruning (then re-training the survivors) works so well, and why big nets are "over-parameterised".`;
  };
  $("input", w).oninput = draw; $(".regen", w).onclick = regen; regen();
}

/* ---------- W: rank-1 LoRA, train then merge ---------- */
function initLoraMerge() {
  const w = $("#w-loramerge"); if (!w) return;
  const W0 = [[0.5, -0.2, 0.1, 0.0], [0.3, 0.8, -0.4, 0.2], [-0.1, 0.0, 0.6, 0.3], [0.2, -0.5, 0.1, 0.9]];
  const x = [1, 2, -1, 0.5];
  const target = [[0, 0.05, -0.05, 0.1], [0, 0.1, -0.1, 0.2], [0, -0.05, 0.05, -0.1], [0, 0.15, -0.15, 0.3]]; // a rank-1 "ideal" update
  let A, B, steps, merged;
  const r = 1;
  const init = () => { A = [[0.4, 0.3, -0.35, 0.6]]; B = [[0], [0], [0], [0]]; steps = 0; merged = false; draw(); };
  const scale = () => +$("input[type=range]", w).value / r;
  const dW = () => W0.map((_, i) => W0[0].map((_, j) => scale() * B[i][0] * A[0][j]));
  const step = () => { // gradient descent on ||ΔW - target||² wrt B (A fixed for clarity; A also learns in practice)
    if (merged) return; const s = scale(); const D = dW();
    for (let i = 0; i < 4; i++) { let g = 0; for (let j = 0; j < 4; j++) g += 2 * (D[i][j] - target[i][j]) * s * A[0][j]; B[i][0] -= 0.02 * g; }
    for (let j = 0; j < 4; j++) { let g = 0; for (let i = 0; i < 4; i++) g += 2 * (dW()[i][j] - target[i][j]) * s * B[i][0]; A[0][j] -= 0.02 * g; }
    steps++; draw();
  };
  const mv = (M, v) => M.map(row => row.reduce((s, m, j) => s + m * v[j], 0));
  const tbl = (t, M, hl) => `<div class="mat"><div class="mt">${t}</div><table>${M.map(row => `<tr>${row.map(v => `<td style="${hl && Math.abs(v) > 1e-9 ? "background:#dff3e4;color:#123" : ""}">${v.toFixed(3)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  const draw = () => {
    $(".av", w).textContent = $("input[type=range]", w).value;
    const D = dW(); const Wm = W0.map((row, i) => row.map((v, j) => v + D[i][j]));
    const Ax = A[0].reduce((s, a, j) => s + a * x[j], 0);
    const hU = mv(W0, x).map((v, i) => v + scale() * B[i][0] * Ax), hM = mv(Wm, x);
    $(".mats", w).innerHTML = merged
      ? tbl("W = W₀ + (α/r)·BA  (merged, frozen LoRA removed)", Wm, false)
      : tbl("W₀ (frozen)", W0) + tbl("B (4×1, trained)", B, true) + tbl("A (1×4, trained)", A, true) + tbl("ΔW = (α/r)·B·A (rank 1)", D, true);
    const err = Math.sqrt(D.flat().reduce((s, v, k) => s + (v - target.flat()[k]) ** 2, 0));
    $(".out", w).textContent = (merged ? "MERGED. One plain 4×4 matmul again: zero extra inference cost.\n" : `steps = ${steps}   ||ΔW − ideal update|| = ${err.toFixed(4)}${steps === 0 ? "   (B = 0 ⇒ ΔW = 0: we start EXACTLY at the pretrained model)" : ""}\n`) +
      `x = [${x.join(", ")}]\nunmerged  h = W₀x + (α/r)·B(Ax) = [${hU.map(v => v.toFixed(3)).join(", ")}]\nmerged    h = (W₀ + (α/r)BA)x   = [${hM.map(v => v.toFixed(3)).join(", ")}]   ← identical\n` +
      `trainable: ${r * (4 + 4)} numbers (B and A) vs ${4 * 4} for full fine-tuning of this layer. At d = k = 4096 that's 8,192 vs 16.8M.`;
    $(".merge", w).textContent = merged ? "Un-merge (subtract BA)" : "Merge into W";
  };
  $(".init", w).onclick = init; $(".step", w).onclick = step; $(".step10", w).onclick = () => { for (let i = 0; i < 10; i++) step(); };
  $(".merge", w).onclick = () => { merged = !merged; draw(); };
  $("input[type=range]", w).oninput = draw;
  init();
}

/* ---------- W: PEFT method comparator ---------- */
const PEFT_MODELS = [
  { name: "Llama-2-7B", N: 6.74e9, L: 32, d: 4096, f: 11008 },
  { name: "Llama-2-13B", N: 13.0e9, L: 40, d: 5120, f: 13824 },
  { name: "LLaMA-65B", N: 65.2e9, L: 80, d: 8192, f: 22016 },
  { name: "GPT-3 175B", N: 175e9, L: 96, d: 12288, f: 49152 }
];
function initPeftCalc() {
  const w = $("#w-peft"); if (!w) return;
  const sel = $(".model", w); sel.innerHTML = PEFT_MODELS.map((m, i) => `<option value="${i}">${m.name}</option>`).join(""); sel.value = 0;
  const GB = b => b / 1e9;
  const upd = () => {
    const M = PEFT_MODELS[+sel.value], r = +$(".r", w).value, p = +$(".p", w).value, m = +$(".m", w).value, all = $(".all", w).checked;
    $(".rv", w).textContent = r; $(".pv", w).textContent = p; $(".mv", w).textContent = m;
    const { N, L, d, f } = M;
    const lora = all ? L * (4 * r * 2 * d + 3 * r * (d + f)) : L * 2 * r * 2 * d;
    const meth = [
      ["Full fine-tuning (bf16 + Adam)", N, N * 16, "#dc2626"],
      [`LoRA r=${r} (${all ? "all linear" : "q,v"}), bf16 base`, lora, N * 2 + lora * 16, "#2563eb"],
      [`QLoRA r=${r}, 4-bit NF4 base`, lora, N * 0.516 + lora * 16, "#0f766e"],
      [`Adapters m=${m} (2 per layer)`, L * 2 * (2 * d * m + m + d), N * 2 + L * 2 * (2 * d * m + m + d) * 16, "#7e22ce"],
      [`Prefix tuning p=${p}`, 2 * L * p * d, N * 2 + 2 * L * p * d * 16, "#d97706"],
      [`Prompt tuning p=${p}`, p * d, N * 2 + p * d * 16, "#db2777"]
    ];
    const maxB = Math.max(...meth.map(x => x[2]));
    const gpus = [[24e9, "24GB"], [48e9, "48GB"], [80e9, "80GB"]];
    $(".peftbars", w).innerHTML = `<div class="small">GPU memory for weights + gradients + Adam states (activations not included). Dashed red lines: 24 / 48 / 80 GB GPUs.</div>` +
      meth.map(([n, T, B, c]) => `<div class="row"><span class="lab">${n}</span><span class="track"><span class="fill" style="display:block;width:${Math.max(0.5, 100 * B / maxB)}%;background:${c}"></span>${gpus.filter(g => g[0] < maxB).map(g => `<span class="gpu" style="left:${100 * g[0] / maxB}%" title="${g[1]}"></span>`).join("")}</span><span class="val">${GB(B).toFixed(GB(B) < 10 ? 1 : 0)} GB · ${human(T)}</span></div>`).join("");
    $(".out", w).textContent = meth.map(([n, T, B]) => `${n.padEnd(38)} trainable ${human(T).padStart(7)} (${(100 * T / N).toFixed(T / N < 1e-4 ? 5 : 3)}%)  ckpt ≈ ${T * 2 / 1e6 < 1000 ? (T * 2 / 1e6).toFixed(1) + " MB" : (T * 2 / 1e9).toFixed(1) + " GB"}`).join("\n") +
      `\n\nAssumptions: full FT ≈ 16 bytes/param (bf16 weights + grads, fp32 Adam m, v and master weights). PEFT: frozen bf16 base (2 B/param, NF4 ≈ 0.52 B/param with double quantisation) + 16 B per trainable param. Checkpoint = trainable params in bf16.`;
  };
  [sel, $(".r", w), $(".p", w), $(".m", w), $(".all", w)].forEach(e => e.oninput = e.onchange = upd); upd();
}

/* ---------- W: mt0-large trainable params (the notebook) ---------- */
function initMt0() {
  const w = $("#w-mt0"); if (!w) return;
  const d = 1024, inner = 1024, ff = 2816, Le = 24, Ld = 24, BASE = 1229581312;
  const attnBlocks = Le + 2 * Ld, ffnBlocks = Le + Ld;
  const mods = { q: [attnBlocks, d, inner], k: [attnBlocks, d, inner], v: [attnBlocks, d, inner], o: [attnBlocks, inner, d], wi: [2 * ffnBlocks, d, ff], wo: [ffnBlocks, ff, d] };
  const upd = () => {
    const r = +$("input[type=range]", w).value; $(".rv", w).textContent = r;
    const on = $$("input[type=checkbox]", w).filter(c => c.checked).map(c => c.dataset.mod);
    let T = 0; const lines = [];
    on.forEach(k => { const [n, i, o] = mods[k]; const t = n * r * (i + o); T += t; lines.push(`  ${(k === "wi" ? "wi_0+wi_1" : k).padEnd(10)} ${String(n).padStart(3)} matrices × r(${i}+${o}) = ${t.toLocaleString()}`); });
    const all = BASE + T;
    $(".out", w).textContent = `${lines.join("\n") || "  (no modules selected)"}\n\ntrainable params: ${T.toLocaleString()} || all params: ${all.toLocaleString()} || trainable%: ${(100 * T / all).toFixed(4)}\nadapter file (fp32): ≈ ${(T * 4 / 1e6).toFixed(1)} MB   vs full model ≈ ${(all * 4 / 1e9).toFixed(2)} GB` +
      (r === 8 && on.join() === "q,v" ? "\n✓ exactly the notebook's print_trainable_parameters() output" : "");
  };
  $$("input", w).forEach(i => i.oninput = i.onchange = upd); upd();
}

/* ---------- W: pass@k estimator (CME295 L6) ---------- */
function initPassK() {
  const w = $("#w-passk"); if (!w) return;
  const N = $(".n", w), C = $(".c", w), K = $(".k", w);
  // 1 - C(n-c,k)/C(n,k) computed as a stable product
  const passk = (n, c, k) => { if (n - c < k) return 1; let p = 1; for (let i = 0; i < k; i++) p *= (n - c - i) / (n - i); return 1 - p; };
  const upd = () => {
    const n = +N.value; C.max = n; K.max = n; const c = Math.min(+C.value, n), k = Math.min(+K.value, n);
    $(".nv", w).textContent = n; $(".cv", w).textContent = c; $(".kv", w).textContent = k;
    const pk = passk(n, c, k), p1 = c / n, naive = 1 - Math.pow(1 - p1, k);
    const terms = []; for (let i = 0; i < Math.min(k, 4); i++) terms.push(`${n - c - i}/${n - i}`);
    $(".out", w).textContent = `P(all ${k} picked are wrong) = ${terms.join(" × ")}${k > 4 ? " × …" : ""} = ${(1 - pk).toFixed(4)}\n` +
      `pass@${k} = 1 − C(${n - c},${k})/C(${n},${k}) = ${pk.toFixed(4)}\n` +
      `pass@1 = c/n = ${p1.toFixed(4)}   (for comparison, 1−(1−c/n)^k with replacement = ${naive.toFixed(4)})` +
      (c === 0 ? "\nc = 0: no attempt ever succeeded, so pass@k = 0 for every k." : n - c < k ? `\nFewer than ${k} wrong samples exist, so any ${k} picks must include a correct one → 1.` : "");
  };
  [N, C, K].forEach(i => i.oninput = upd); upd();
}

/* ---------- W: GRPO length bias vs DAPO / Dr. GRPO ---------- */
function initLenBias() {
  const w = $("#w-lenbias"); if (!w) return;
  const S = $(".ls", w), Lg = $(".ll", w);
  const upd = () => {
    const s = +S.value, l = +Lg.value; $(".lsv", w).textContent = s; $(".llv", w).textContent = l;
    const G = 2, A = -1;
    const rows = [
      ["GRPO  (1/G · 1/|oᵢ|)", A / (G * s), A / (G * l)],
      ["DAPO  (1/Σ|oᵢ|)", A / (s + l), A / (s + l)],
      ["Dr. GRPO (1/G)", A / G, A / G]
    ];
    const mx = Math.max(...rows.flatMap(r => [Math.abs(r[1]), Math.abs(r[2])]));
    $(".bars", w).innerHTML = rows.map(([n, a, b]) => `<div style="margin:6px 0"><div class="small"><b>${n}</b></div>` +
      [["short", a, s], ["long", b, l]].map(([lab, v, len]) => `<div style="display:flex;align-items:center;gap:8px;font-family:var(--mono);font-size:13px"><span style="width:48px">${lab}</span><span style="display:inline-block;height:12px;border-radius:3px;background:#d64545;width:${Math.max(2, 260 * Math.abs(v) / mx)}px"></span><span>${v.toExponential(2)} per token · total ${(v * len).toFixed(2)}</span></div>`).join("") + `</div>`).join("");
    const ratio = l / s;
    $(".out", w).textContent = `GRPO: each wrong token in the short answer is pushed down ${ratio.toFixed(1)}× harder than one in the long answer.\n` +
      `Both answers get the same total push (−1/G each), so being long dilutes the blame per token → longer wrong answers are "cheaper".\n` +
      `DAPO / Dr. GRPO: every wrong token costs the same, so the total penalty grows with length and rambling stops paying.`;
  };
  [S, Lg].forEach(i => i.oninput = upd); upd();
}

/* ---------- W: on-policy distillation toy (Huang video) ---------- */
function initOPD() {
  const w = $("#w-opd"); if (!w) return;
  const toks = ["= 5", "then", "5 × 4", "= 20"];
  const sLp = [-0.1, -0.2, -0.1, -0.3];             // student log-probs (fixed)
  const tDef = [-4.0, -0.3, -0.2, -0.4];            // teacher log-probs from the video
  let tLp = tDef.slice();
  $(".sliders", w).innerHTML = toks.map((t, i) => `<div class="ctl"><label style="width:170px">teacher p(<code>${t}</code>)</label><input type="range" min="0.001" max="0.99" step="0.001" data-i="${i}"><b class="pv"></b></div>`).join("");
  const sl = $$(".sliders input", w);
  const sync = () => sl.forEach((r, i) => r.value = Math.exp(tLp[i]));
  const render = () => {
    const rkl = sLp.map((s, i) => s - tLp[i]), adv = rkl.map(r => -r);
    const tot = rkl.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    sl.forEach((r, i) => $$(".pv", w)[i].textContent = `${Math.exp(tLp[i]).toFixed(3)}  (log ${tLp[i].toFixed(2)})`);
    $(".rolls", w).innerHTML = `<span class="small">prompt 2 + 3 × 4 = ?   student wrote:</span><br>` + toks.map((t, i) => `<span class="tok ${adv[i] < -1 ? "down" : adv[i] > 0.05 ? "up" : ""}" style="${adv[i] < -1 ? "background:#ffe1e1;color:#511" : ""}">${t}<br><small>rkl ${rkl[i].toFixed(2)}</small></span>`).join("");
    const big = rkl.indexOf(Math.max(...rkl));
    $(".out", w).textContent =
      `s_lp      = [${sLp.map(x => x.toFixed(2)).join(", ")}]   student, fixed\n` +
      `t_lp      = [${tLp.map(x => x.toFixed(2)).join(", ")}]\n` +
      `rkl       = s_lp − t_lp = [${rkl.map(x => x.toFixed(2)).join(", ")}]\n` +
      `advantage = −rkl        = [${adv.map(x => x.toFixed(2)).join(", ")}]\n` +
      `loss = mean(rkl.detach() · s_lp) = ${(rkl.reduce((a, r, i) => a + r * sLp[i], 0) / 4).toFixed(3)}\n\n` +
      (Math.max(...rkl) < 0.5 ? "Teacher roughly agrees with every token → tiny update." :
        `“${toks[big]}” carries ${(100 * Math.max(0, rkl[big]) / tot).toFixed(0)}% of the signal → that token's probability is pushed down hardest.\n` +
        `RL would instead see one scalar (reward 0 for "= 20") and blame all ${toks.length} tokens equally.`);
  };
  sl.forEach(r => r.oninput = () => { tLp[+r.dataset.i] = Math.log(+r.value); render(); });
  $(".reset", w).onclick = () => { tLp = tDef.slice(); sync(); render(); };
  $(".agree", w).onclick = () => { tLp = sLp.slice(); sync(); render(); };
  sync(); render();
}

function redrawAll() { $$(".widget").forEach(w => w._redraw && w._redraw()); }

function renderMath() {
  if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
}

window.addEventListener("DOMContentLoaded", () => {
  initChrome(); initQuizzes(); initTeddy(); initBPE(); initSampling(); initMask(); initCE(); initMLM(); initChin(); initPacking(); initRope(); initTemplate(); initLoRA(); initBT(); initKL(); initPPO(); initDPO(); initGRPO(); initHack(); initMethods(); initPrompt(); initPrune(); initLoraMerge(); initPeftCalc(); initMt0(); initPassK(); initLenBias(); initOPD();
});
window.addEventListener("load", renderMath);
