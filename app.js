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
  if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], ignoredClasses: ["out", "nomath"], throwOnError: false });
}

window.addEventListener("DOMContentLoaded", () => {
  initChrome(); initQuizzes(); initTeddy(); initBPE(); initSampling(); initMask(); initCE(); initMLM(); initChin(); initPacking(); initRope(); initTemplate(); initLoRA(); initBT(); initKL(); initPPO(); initDPO(); initGRPO(); initHack(); initMethods(); initPrompt(); initPrune(); initLoraMerge(); initPeftCalc(); initMt0(); initPassK(); initLenBias(); initOPD();
});
window.addEventListener("load", renderMath);

/* ================= Systems + inference + reasoning widgets (CME295 L5, CS224N L12–13, Modular handbook) ================= */
const cv = c => { const x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height); return x; };
const ink = () => cssv("--ink") || "#222", mut = () => cssv("--muted") || "#666", line = () => cssv("--line") || "#ddd";
const radio = (w, sel, cb) => { const bs = $$(sel, w); bs.forEach(b => b.onclick = () => { bs.forEach(x => x.classList.toggle("on", x === b)); cb(b); }); };
const hbar = (frac, col, wpx = 300) => `<span style="display:inline-block;height:12px;border-radius:3px;vertical-align:middle;background:${col};width:${Math.max(1, Math.min(1, frac) * wpx)}px"></span>`;

/* ---------- memory per GPU (training vs inference, ZeRO) ---------- */
function initMem() {
  const w = $("#w-mem"); if (!w) return;
  let z = "0";
  const upd = () => {
    const P = +$(".p", w).value * 1e9, G = +$(".g", w).value, H = +$(".hbm", w).value;
    $(".pv", w).textContent = (+$(".p", w).value).toString(); $(".gv", w).textContent = G;
    let parts;
    if (z === "inf") parts = [["weights (BF16)", 2 * P / G]];
    else {
      const sh = { "0": [1, 1, 1], "1": [1, 1, G], "2": [1, G, G], "3": [G, G, G] }[z];
      parts = [["weights (BF16)", 2 * P / sh[0]], ["gradients (BF16)", 2 * P / sh[1]], ["Adam m, v + FP32 master", 12 * P / sh[2]]];
    }
    const tot = parts.reduce((a, b) => a + b[1], 0) / 1e9;
    const cols = ["#2563eb", "#d97706", "#7c3aed"];
    $(".bars", w).innerHTML = parts.map(([n, b], i) => `<div style="font-family:var(--mono);font-size:13px"><span style="display:inline-block;width:210px">${n}</span>${hbar(b / 1e9 / Math.max(H, tot), cols[i], 380)} ${(b / 1e9).toFixed(1)} GB</div>`).join("") +
      `<div style="font-family:var(--mono);font-size:13px;margin-top:4px"><span style="display:inline-block;width:210px"><b>total vs ${H} GB</b></span>${hbar(Math.min(tot, H) / Math.max(H, tot), tot > H ? "#d64545" : "#2e9a52", 380)} ${tot.toFixed(1)} GB</div>`;
    const name = { inf: "Inference: each GPU holds 1/" + G + " of the BF16 weights (tensor parallel)", "0": "Plain data parallel: every GPU holds everything", "1": "ZeRO-1: optimizer state sharded", "2": "ZeRO-2: optimizer state + gradients sharded", "3": "ZeRO-3/FSDP: everything sharded" }[z];
    $(".out", w).textContent = `${name}\nPer GPU: ${tot.toFixed(1)} GB of ${H} GB → ${tot <= H ? "fits ✓ (activations and KV cache still need room)" : "does NOT fit ✗"}` +
      (z !== "inf" ? `\nWhole job: ${(16 * P / 1e9).toFixed(0)} GB of training state = 16 bytes × ${(P / 1e9).toFixed(1)}B params` : "");
  };
  [".p", ".g", ".hbm"].forEach(s => $(s, w).oninput = upd);
  radio(w, "button[data-z]", b => { z = b.dataset.z; upd(); }); upd();
}

/* ---------- online softmax stepper ---------- */
function initOnline() {
  const w = $("#w-online"); if (!w) return;
  let s, v, t;
  const fresh = () => { s = Array.from({ length: 6 }, () => +(Math.random() * 16 - 2).toFixed(1)); s[3] = +(10 + Math.random() * 4).toFixed(1); v = Array.from({ length: 6 }, () => +(Math.random() * 10 - 5).toFixed(1)); t = 0; };
  const draw = () => {
    let m = -Infinity, N = 0, Dn = 0; const rows = [];
    for (let i = 0; i < t; i++) {
      const mn = Math.max(m, s[i]), a = m === -Infinity ? 0 : Math.exp(m - mn), e = Math.exp(s[i] - mn);
      N = a * N + e * v[i]; Dn = a * Dn + e; rows.push([i + 1, s[i], v[i], mn, a, e, N, Dn]); m = mn;
    }
    const ex = s.map(x => Math.exp(x - Math.max(...s))), Z = ex.reduce((a, b) => a + b, 0), exact = ex.reduce((a, e, i) => a + e / Z * v[i], 0);
    $(".tbl", w).innerHTML = `<table style="font-family:var(--mono);font-size:13px"><tr><th>t</th><th>s_t</th><th>v_t</th><th>m_t (max so far)</th><th>α = e^(m_old−m_t)</th><th>e^(s_t−m_t)</th><th>N_t</th><th>D_t</th></tr>` +
      s.map((x, i) => i < t ? `<tr><td>${rows[i][0]}</td><td>${x}</td><td>${v[i]}</td><td>${rows[i][3]}</td><td>${rows[i][4] === 0 ? "—" : rows[i][4].toPrecision(3)}</td><td>${rows[i][5].toPrecision(3)}</td><td>${rows[i][6].toPrecision(4)}</td><td>${rows[i][7].toPrecision(4)}</td></tr>`
        : `<tr style="opacity:.35"><td>${i + 1}</td><td>${x}</td><td>${v[i]}</td><td colspan="5">not loaded yet</td></tr>`).join("") + "</table>";
    const naiveMax = Math.max(...s.map(x => Math.exp(x)));
    $(".out", w).textContent = t === 0 ? `Press "Next key". Note e^(max s) = ${naiveMax.toExponential(2)}: in FP16 (max ≈ 65,504) the naive sum would overflow.` :
      `After ${t} key(s): output so far N/D = ${(N / Dn).toFixed(4)}` + (t === s.length ? `\nExact softmax(s)·v over the full row = ${exact.toFixed(4)}  → identical (FlashAttention is exact).\nEvery exponential stayed ≤ 1, so nothing overflowed.` : `\nWhen a new maximum arrives, α < 1 shrinks the old sums onto the new scale.`);
  };
  $(".step", w).onclick = () => { if (t < 6) t++; draw(); };
  $(".all", w).onclick = () => { t = 6; draw(); };
  $(".reset", w).onclick = () => { t = 0; draw(); };
  $(".rnd", w).onclick = () => { fresh(); draw(); };
  fresh(); draw();
}

/* ---------- pipeline bubble ---------- */
function initPipe() {
  const w = $("#w-pipe"); if (!w) return;
  const upd = () => {
    const p = +$(".ps", w).value, m = +$(".ms", w).value; $(".psv", w).textContent = p; $(".msv", w).textContent = m;
    const T = 2 * (m + p - 1), cell = Math.max(10, Math.min(26, Math.floor(700 / T)));
    let h = `<div style="display:inline-grid;grid-template-columns:70px repeat(${T},${cell}px);gap:2px;font-family:var(--mono);font-size:10px;margin-top:6px">`;
    for (let d = p - 1; d >= 0; d--) {
      h += `<div style="font-size:12px">GPU ${d}</div>`;
      for (let k = 0; k < T; k++) {
        let lab = "", bg = "var(--soft)";
        const f = k - d; if (f >= 0 && f < m) { lab = "F" + (f + 1); bg = "#93c5fd"; }
        const b = k - (m + p - 1) - (p - 1 - d); if (b >= 0 && b < m) { lab = "B" + (b + 1); bg = "#fdba74"; }
        h += `<div style="height:22px;background:${bg};border-radius:3px;display:flex;align-items:center;justify-content:center;color:#123">${cell >= 20 ? lab : ""}</div>`;
      }
    }
    $(".grid", w).innerHTML = h + "</div>";
    const bub = (p - 1) / (m + p - 1);
    $(".out", w).textContent = `Grey cells = idle (the bubble). Idle fraction = (p−1)/(m+p−1) = ${p - 1}/${m + p - 1} = ${(100 * bub).toFixed(0)}%.\n` +
      (m < p ? "Fewer micro-batches than stages: most GPUs spend most of the time waiting." : m >= 4 * p ? "Many micro-batches: the bubble is small, at the cost of smaller per-GPU batches." : "Add micro-batches to shrink the bubble.");
  };
  [".ps", ".ms"].forEach(s => $(s, w).oninput = upd); upd();
}

/* ---------- RoPE relative position ---------- */
function initRopeRel() {
  const w = $("#w-roperel"); if (!w) return;
  const d = 8, b = 10000; const q = [0.9, -0.3, 0.5, 0.8, -0.6, 0.2, 0.4, -0.7], k = [0.4, 0.7, -0.2, 0.9, 0.3, -0.5, 0.6, 0.1];
  const rot = (x, m) => { const y = x.slice(); for (let i = 0; i < d / 2; i++) { const th = m * Math.pow(b, -2 * i / d), c = Math.cos(th), s = Math.sin(th); y[2 * i] = c * x[2 * i] - s * x[2 * i + 1]; y[2 * i + 1] = s * x[2 * i] + c * x[2 * i + 1]; } return y; };
  const dot = (a, c) => a.reduce((s, x, i) => s + x * c[i], 0), nrm = a => Math.sqrt(dot(a, a));
  const upd = () => {
    const m = +$(".m", w).value, dl = +$(".dlt", w).value, sh = +$(".sh", w).value;
    $(".mv", w).textContent = m; $(".dv", w).textContent = dl; $(".shv", w).textContent = sh;
    const m1 = m + sh, n1 = m + dl + sh, n0 = m + dl;
    const sA = dot(rot(q, m), rot(k, Math.max(0, n0))), sB = dot(rot(q, m1), rot(k, Math.max(0, n1)));
    const add = (x, p) => x.map((v, i) => v + (i % 2 ? Math.cos(p / Math.pow(b, (i - 1) / d)) : Math.sin(p / Math.pow(b, i / d))));
    const aA = dot(add(q, m), add(k, n0)), aB = dot(add(q, m1), add(k, n1));
    $(".out", w).textContent = `Query at m = ${m}, key at n = ${n0}   →  RoPE score q̃·k̃ = ${sA.toFixed(5)}\n` +
      `Shift both by ${sh}: m = ${m1}, n = ${n1}  →  RoPE score = ${sB.toFixed(5)}   ${Math.abs(sA - sB) < 1e-9 ? "✓ identical: only n − m matters" : ""}\n` +
      `Additive sinusoidal (for contrast): ${aA.toFixed(4)} vs ${aB.toFixed(4)}   ${Math.abs(aA - aB) > 1e-6 ? "✗ changes with absolute position" : ""}\n` +
      `|q| = ${nrm(q).toFixed(4)}, |R q| = ${nrm(rot(q, m1)).toFixed(4)}  (rotation preserves the norm)`;
  };
  [".m", ".dlt", ".sh"].forEach(s => $(s, w).oninput = upd); upd();
}

/* ---------- GAE ---------- */
function initGAE() {
  const w = $("#w-gae"); if (!w) return;
  const V = [0.2, 0.3, 0.5, 0.6, 0.8], toks = ["The", "answer", "is", "3", "boxes"];
  $(".vals", w).innerHTML = toks.map((t, i) => `<label style="display:inline-block;margin:4px 10px 4px 0">V(“${t}”) <input type="range" min="-1" max="1" step="0.05" value="${V[i]}" data-i="${i}" style="width:110px"> <b class="vv${i}"></b></label>`).join("");
  const upd = () => {
    $$(".vals input", w).forEach(x => V[+x.dataset.i] = +x.value);
    const R = +$(".R", w).value, g = +$(".ga", w).value, l = +$(".la", w).value; $(".Rv", w).textContent = R; $(".gav", w).textContent = g; $(".lav", w).textContent = l;
    V.forEach((x, i) => $(".vv" + i, w).textContent = x.toFixed(2));
    const T = 5, r = [0, 0, 0, 0, R], d = r.map((x, t) => x + g * (t + 1 < T ? V[t + 1] : 0) - V[t]);
    const A = Array(T).fill(0); let acc = 0; for (let t = T - 1; t >= 0; t--) { acc = d[t] + g * l * acc; A[t] = acc; }
    $(".out", w).innerHTML = "";
    $(".out", w).textContent = `token     V(s_t)   δ_t = r_t + γV(s_t+1) − V(s_t)    Â_t (GAE)\n` + toks.map((t, i) => `${t.padEnd(8)}  ${V[i].toFixed(2).padStart(5)}    ${d[i].toFixed(3).padStart(7)}                       ${A[i].toFixed(3).padStart(7)}`).join("\n") +
      `\n\nλ = 0: Â_t = δ_t (each token judged only by the critic's change of mind, low variance, biased).\nλ = 1, γ = 1: Â_t = R − V(s_t) for every token (Monte-Carlo, unbiased, noisy).\nGRPO skips all this: every token gets the same group-normalised advantage.`;
  };
  $$("input", w).forEach(x => x.oninput = upd); upd();
}

/* ---------- sync vs async RL ---------- */
function initAsync() {
  const w = $("#w-async"); if (!w) return;
  const upd = () => {
    const g = +$(".gt", w).value, t = +$(".tt", w).value; $(".gtv", w).textContent = g; $(".ttv", w).textContent = t;
    const H = 30, sc = 22;
    const lane = (name, segs) => `<div style="display:flex;align-items:center;gap:6px;margin:3px 0;font-family:var(--mono);font-size:12px"><span style="width:150px">${name}</span><div style="position:relative;height:20px;width:${H * sc}px;background:var(--soft);border-radius:4px">` +
      segs.filter(s => s[0] < H).map(([a, len, c, lab]) => `<div style="position:absolute;left:${a * sc}px;width:${Math.min(len, H - a) * sc - 2}px;top:0;bottom:0;background:${c};border-radius:3px;color:#123;font-size:10px;overflow:hidden;padding-left:2px">${lab}</div>`).join("") + "</div></div>";
    const sg = [], st = []; let x = 0, k = 1; while (x < H) { sg.push([x, g, "#93c5fd", "gen " + k]); st.push([x + g, t, "#fdba74", "train " + k]); x += g + t; k++; }
    const ag = [], at = []; const per = Math.max(g, t); for (let i = 0; i * per < H; i++) { ag.push([i * per, g, "#93c5fd", "gen " + (i + 1)]); at.push([(i + 1) * per, t, "#fdba74", "train " + (i + 1)]); }
    $(".lanes", w).innerHTML = "<div class='small'>Synchronous (one GPU pool alternates)</div>" + lane("generation GPUs", sg) + lane("training GPUs", st) +
      "<div class='small' style='margin-top:6px'>Asynchronous (generate batch k+1 while training on batch k)</div>" + lane("generation GPUs", ag) + lane("training GPUs", at);
    const syncU = 0.5, asyncU = (g + t) / (2 * per);
    $(".out", w).textContent = `Sync: a batch every ${g + t} units; each pool busy ${(100 * syncU).toFixed(0)}% of the time; rollouts perfectly on-policy.\n` +
      `Async: a batch every ${per} units (${((g + t) / per).toFixed(2)}× throughput); pools busy ${(100 * asyncU).toFixed(0)}%; rollouts are 1 policy update stale → importance ratios + clipping needed.`;
  };
  [".gt", ".tt"].forEach(s => $(s, w).oninput = upd); upd();
}

/* ---------- test-time compute: oracle vs majority vs best-of-N ---------- */
function initTTC() {
  const w = $("#w-ttc"); if (!w) return;
  const c = $("canvas", w);
  const sim = (p, W, va, N, trials = 2500) => {
    let maj = 0, bon = 0; let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let t = 0; t < trials; t++) {
      const cnt = new Array(W + 1).fill(0); let best = -1, bestCorrect = false;
      for (let i = 0; i < N; i++) {
        const ok = rnd() < p; const a = ok ? 0 : 1 + Math.floor(rnd() * W); cnt[a]++;
        const sc = (ok ? (rnd() < va ? 1 : 0) : (rnd() < va ? 0 : 1)) + rnd() * 0.5;
        if (sc > best) { best = sc; bestCorrect = ok; }
      }
      const mx = Math.max(...cnt); const winners = cnt.map((x, i) => x === mx ? i : -1).filter(i => i >= 0);
      if (winners.includes(0)) maj += 1 / winners.length; if (bestCorrect) bon++;
    }
    return [maj / trials, bon / trials];
  };
  const draw = () => {
    const p = +$(".p", w).value, W = +$(".w", w).value, va = +$(".va", w).value;
    $(".pv", w).textContent = p.toFixed(2); $(".wv", w).textContent = W; $(".vav", w).textContent = va.toFixed(2);
    const Ns = [1, 2, 4, 8, 16, 32, 64], res = Ns.map(N => [1 - Math.pow(1 - p, N), ...sim(p, W, va, N)]);
    const x = cv(c), L = 50, B = 30, Wd = c.width - L - 150, Ht = c.height - B - 15;
    x.strokeStyle = line(); x.fillStyle = mut(); x.font = "12px sans-serif";
    for (let i = 0; i <= 4; i++) { const y = 15 + Ht * (1 - i / 4); x.beginPath(); x.moveTo(L, y); x.lineTo(L + Wd, y); x.stroke(); x.fillText((i * 25) + "%", 12, y + 4); }
    Ns.forEach((N, i) => x.fillText("N=" + N, L + Wd * i / (Ns.length - 1) - 14, c.height - 10));
    const ser = [["oracle (pass@N)", "#9ca3af"], ["majority vote", "#2563eb"], ["best-of-N, verifier", "#d97706"]];
    ser.forEach(([n, col], s) => {
      x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath();
      res.forEach((r, i) => { const px = L + Wd * i / (Ns.length - 1), py = 15 + Ht * (1 - r[s]); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
      x.fillStyle = col; x.fillRect(L + Wd + 14, 20 + s * 20, 12, 12); x.fillStyle = ink(); x.fillText(n, L + Wd + 30, 30 + s * 20);
    }); x.lineWidth = 1;
    const r64 = res[res.length - 1];
    $(".out", w).textContent = `p = ${p.toFixed(2)} per sample, wrong answers spread over ${W} distinct values, verifier right ${(100 * va).toFixed(0)}% of the time.\n` +
      `N = 64 → oracle ${(100 * r64[0]).toFixed(1)}%, majority vote ${(100 * r64[1]).toFixed(1)}%, best-of-N ${(100 * r64[2]).toFixed(1)}%.\n` +
      (p * (W + 1) < 1 && W > 1 ? "Majority vote can still win with p < 50%, as long as the right answer is the most common one." : "") +
      (p < 1 / (W + 1) ? "\nHere a single wrong answer is more common than the right one, so voting gets worse with N." : "");
  };
  [".p", ".w", ".va"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- forward vs reverse KL ---------- */
function initFKL() {
  const w = $("#w-fkl"); if (!w) return;
  const c = $("canvas", w); const xs = []; for (let x = -12; x <= 12; x += 0.05) xs.push(x);
  const g = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
  const P = gap => xs.map(x => 0.5 * g(x, -gap / 2, 0.8) + 0.5 * g(x, gap / 2, 0.8));
  const kl = (a, b) => a.reduce((s, ai, i) => s + (ai > 1e-12 ? ai * Math.log(ai / Math.max(b[i], 1e-300)) * 0.05 : 0), 0);
  const draw = () => {
    const mu = +$(".mu", w).value, sd = +$(".sd", w).value, gap = +$(".gap", w).value;
    $(".muv", w).textContent = mu.toFixed(2); $(".sdv", w).textContent = sd.toFixed(2); $(".gapv", w).textContent = gap.toFixed(1);
    const p = P(gap), q = xs.map(x => g(x, mu, sd));
    const x = cv(c), H = c.height - 25, mx = Math.max(...p, ...q) * 1.1;
    const X = v => (v + 12) / 24 * c.width, Y = v => H - v / mx * (H - 10);
    const curve = (arr, col, fill) => { x.beginPath(); arr.forEach((v, i) => i ? x.lineTo(X(xs[i]), Y(v)) : x.moveTo(X(xs[i]), Y(v))); if (fill) { x.lineTo(X(12), H); x.lineTo(X(-12), H); x.fillStyle = fill; x.fill(); } else { x.strokeStyle = col; x.lineWidth = 2.5; x.stroke(); x.lineWidth = 1; } };
    curve(p, null, "rgba(37,99,235,.25)"); curve(p, "#2563eb"); curve(q, "#db2777");
    x.fillStyle = ink(); x.font = "12px sans-serif"; x.fillText("teacher P (two modes)", 10, 16); x.fillStyle = "#db2777"; x.fillText("student Q (one Gaussian)", 10, 32);
    $(".out", w).textContent = `forward KL(P‖Q) = ${kl(p, q).toFixed(3)}   (mass-covering: punishes Q≈0 where P>0)\nreverse KL(Q‖P) = ${kl(q, p).toFixed(3)}   (mode-seeking: punishes Q>0 where P≈0)`;
  };
  const fit = rev => {
    const gap = +$(".gap", w).value, p = P(gap); let best = [1e9, 0, 1];
    for (let m = -6; m <= 6; m += 0.1) for (let s = 0.3; s <= 5; s += 0.05) { const q = xs.map(x => g(x, m, s)); const v = rev ? kl(q, p) : kl(p, q); if (v < best[0]) best = [v, m, s]; }
    if (rev && Math.abs(best[1]) < 0.2) { /* symmetric case: pick a mode */ }
    $(".mu", w).value = best[1].toFixed(2); $(".sd", w).value = best[2].toFixed(2); draw();
    $(".out", w).textContent += rev ? "\n→ Reverse KL picked ONE peak and fits it tightly: sharp, confident, but ignores the other mode." : "\n→ Forward KL spreads over BOTH peaks, even putting mass in the empty valley between them.";
  };
  $(".ffit", w).onclick = () => fit(false); $(".rfit", w).onclick = () => { $(".mu", w).value = 2; fit(true); };
  [".mu", ".sd", ".gap"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- decoding lab ---------- */
function initDecode() {
  const w = $("#w-decode"); if (!w) return;
  const D = {
    peaked: { t: ["Paris", "a", "the", "located", "known", "one", "Lyon", "France", "home", "not", "banana", "purple"], z: [6, 2.6, 2.3, 2, 1.8, 1.2, 0.9, 0.8, 0.6, 0.4, -1, -1.5] },
    flat: { t: ["pizza", "sushi", "pasta", "tacos", "curry", "ramen", "chocolate", "rice", "soup", "salad", "cheese", "bread"], z: [2.2, 2.1, 2.0, 1.95, 1.9, 1.85, 1.8, 1.6, 1.5, 1.4, 1.3, 1.2] }
  };
  let cur = "peaked";
  const probs = () => {
    const d = D[cur], T = +$(".t", w).value, K = +$(".k", w).value, Pp = +$(".pp", w).value;
    const e = d.z.map(z => Math.exp(z / T)), Z = e.reduce((a, b) => a + b, 0), p = e.map(x => x / Z);
    const idx = p.map((x, i) => i).sort((a, b) => p[b] - p[a]); const keep = new Set(); let cum = 0;
    for (let r = 0; r < idx.length; r++) { if (r >= K) break; keep.add(idx[r]); cum += p[idx[r]]; if (cum >= Pp) break; }
    const kz = [...keep].reduce((a, i) => a + p[i], 0); return { d, p, keep, q: p.map((x, i) => keep.has(i) ? x / kz : 0), idx };
  };
  const draw = () => {
    $(".tv", w).textContent = (+$(".t", w).value).toFixed(2); $(".kv", w).textContent = $(".k", w).value; $(".ppv", w).textContent = (+$(".pp", w).value).toFixed(2);
    const { d, p, keep, q, idx } = probs();
    $(".bars", w).innerHTML = idx.map(i => `<div style="font-family:var(--mono);font-size:13px;opacity:${keep.has(i) ? 1 : .35}"><span style="display:inline-block;width:92px">${d.t[i]}</span>${hbar(p[i], keep.has(i) ? "#2563eb" : "#9ca3af", 300)} ${(100 * p[i]).toFixed(1)}% ${keep.has(i) ? "→ " + (100 * q[i]).toFixed(1) + "%" : "cut"}</div>`).join("");
    $(".out", w).textContent = `${keep.size} token(s) survive. Bars: probability after temperature; arrow: renormalised probability actually sampled from.`;
  };
  const sample = () => { const { d, q } = probs(); let r = Math.random(), i = 0; while (i < q.length - 1 && (r -= q[i]) > 0) i++; return d.t[i]; };
  $(".samp", w).onclick = () => { const out = Array.from({ length: 20 }, sample); const u = new Set(out).size; $(".out", w).textContent = out.join(", ") + `\n${u} distinct tokens out of 20.`; };
  $(".greedy", w).onclick = () => { const { d, p } = probs(); $(".out", w).textContent = `Greedy always picks “${d.t[p.indexOf(Math.max(...p))]}”: deterministic, zero diversity (temperature, top-k and top-p don't matter).`; };
  [".t", ".k", ".pp"].forEach(s => $(s, w).oninput = draw);
  radio(w, "button[data-d]", b => { cur = b.dataset.d; draw(); }); draw();
}

/* ---------- latency metrics playground ---------- */
function initMetrics() {
  const w = $("#w-metrics"); if (!w) return;
  const S = {
    mixed: [[80, 2200, 220], [150, 1800, 190], [420, 2600, 230], [95, 1300, 160], [120, 2900, 290], [60, 3400, 410]],
    tail: [[70, 1500, 200], [75, 1520, 200], [72, 1490, 200], [68, 1510, 200], [80, 1600, 200], [2400, 9000, 200]],
    stream: [[110, 6100, 1200], [130, 5200, 1000], [90, 900, 150], [160, 7400, 1400], [100, 1200, 200], [140, 3300, 600]]
  };
  let rows;
  const pct = (a, q) => { const s = a.slice().sort((x, y) => x - y); const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  const calc = () => {
    const s1 = +$(".slo1", w).value, s2 = +$(".slo2", w).value;
    const tp = rows.map(([a, e, n]) => (e - a) / (n - 1));
    $$(".tbl tr[data-i]", w).forEach((tr, i) => { const ok = rows[i][0] <= s1 && rows[i][1] <= s2; tr.querySelector(".tp").textContent = tp[i].toFixed(2); tr.querySelector(".ok").textContent = ok ? "✓" : "✗"; tr.querySelector(".ok").style.color = ok ? "#2e9a52" : "#d64545"; });
    const avgTPOT = tp.reduce((a, b) => a + b, 0) / tp.length;
    const avgITL = rows.reduce((a, [t, e]) => a + (e - t), 0) / rows.reduce((a, r) => a + r[2] - 1, 0);
    const ttft = rows.map(r => r[0]), good = rows.filter(r => r[0] <= s1 && r[1] <= s2).length;
    const totTok = rows.reduce((a, r) => a + r[2], 0), span = Math.max(...rows.map(r => r[1])) / 1000;
    $(".out", w).textContent = `Average TPOT (request-weighted) = ${avgTPOT.toFixed(2)} ms/token\nAverage ITL (token-weighted)    = ${avgITL.toFixed(2)} ms/token  ← long responses weigh more\n` +
      `TTFT: mean ${(ttft.reduce((a, b) => a + b, 0) / ttft.length).toFixed(0)} ms · median ${pct(ttft, .5).toFixed(0)} ms · P99 ${pct(ttft, .99).toFixed(0)} ms\n` +
      `Throughput if all ran concurrently: ${(rows.length / span).toFixed(2)} req/s, ${(totTok / span).toFixed(0)} output tok/s\n` +
      `Goodput: ${good}/${rows.length} requests meet TTFT ≤ ${s1} ms and E2EL ≤ ${s2} ms (${(100 * good / rows.length).toFixed(0)}%)`;
  };
  const build = k => {
    rows = S[k].map(r => r.slice());
    $(".tbl", w).innerHTML = `<table style="font-family:var(--mono);font-size:13px"><tr><th>req</th><th>TTFT (ms)</th><th>E2EL (ms)</th><th>output tokens</th><th>TPOT = (E2EL−TTFT)/(N−1)</th><th>SLO</th></tr>` +
      rows.map((r, i) => `<tr data-i="${i}"><td>R${i + 1}</td>` + r.map((v, j) => `<td><input type="number" value="${v}" data-j="${j}" style="width:80px"></td>`).join("") + `<td class="tp"></td><td class="ok"></td></tr>`).join("") + "</table>";
    $$(".tbl tr[data-i]", w).forEach((tr, i) => $$("input", tr).forEach(inp => inp.oninput = () => { rows[i][+inp.dataset.j] = Math.max(1, +inp.value); calc(); }));
    calc();
  };
  [".slo1", ".slo2"].forEach(s => $(s, w).oninput = calc);
  radio(w, "button[data-s]", b => build(b.dataset.s)); build("mixed");
}

/* ---------- roofline ---------- */
function initRoofline() {
  const w = $("#w-roofline"); if (!w) return;
  const c = $("canvas", w);
  const draw = () => {
    const B = 2 ** +$(".b", w).value, n = 2 ** +$(".n", w).value; const [Pt, BW] = $(".gpu", w).value.split(",").map(Number);
    $(".bv", w).textContent = B; $(".nv", w).textContent = n.toLocaleString();
    const Pmax = Pt * 1e12, Bh = BW * 1e12, ridge = Pmax / Bh;
    const x = cv(c), L = 60, Bt = 35, Wd = c.width - L - 20, Ht = c.height - Bt - 15;
    const lx0 = -1, lx1 = 5, ly0 = 11, ly1 = 16;
    const X = I => L + (Math.log10(I) - lx0) / (lx1 - lx0) * Wd, Y = P => 15 + Ht * (1 - (Math.log10(P) - ly0) / (ly1 - ly0));
    x.fillStyle = "rgba(124,58,237,.12)"; x.fillRect(L, 15, X(ridge) - L, Ht); x.fillStyle = "rgba(217,119,6,.12)"; x.fillRect(X(ridge), 15, L + Wd - X(ridge), Ht);
    x.strokeStyle = ink(); x.lineWidth = 2.5; x.beginPath(); x.moveTo(X(10 ** lx0), Y(10 ** lx0 * Bh)); x.lineTo(X(ridge), Y(Pmax)); x.lineTo(X(10 ** lx1), Y(Pmax)); x.stroke(); x.lineWidth = 1;
    x.fillStyle = mut(); x.font = "12px sans-serif";
    for (let e = lx0; e <= lx1; e++) x.fillText("10^" + e, X(10 ** e) - 12, c.height - 18);
    x.fillText("arithmetic intensity I (FLOPs/byte, log)", L + Wd / 2 - 110, c.height - 3);
    x.fillText("memory-bound", L + 8, 32); x.fillText("compute-bound", X(ridge) + 8, 32); x.fillText(`ridge I* = ${ridge.toFixed(0)}`, X(ridge) - 30, Y(Pmax) - 8);
    const pt = (I, col, lab) => { const P = Math.min(Pmax, I * Bh); x.fillStyle = col; x.beginPath(); x.arc(X(I), Y(P), 7, 0, 7); x.fill(); x.fillStyle = ink(); x.fillText(lab, X(I) + 10, Y(P) + 16); return P; };
    const Pd = pt(B, "#2563eb", "decode (B=" + B + ")"), Pp = pt(n, "#d97706", "prefill (n=" + n + ")");
    $(".out", w).textContent = `Decode, batch ${B}: I ≈ ${B} FLOPs/byte → ${(Pd / 1e12).toFixed(1)} TFLOP/s = ${(100 * Pd / Pmax).toFixed(1)}% of peak (${B < ridge ? "memory-bound" : "compute-bound"}).\n` +
      `Prefill, ${n.toLocaleString()} tokens: I ≈ ${n.toLocaleString()} → ${(Pp / 1e12).toFixed(0)} TFLOP/s = ${(100 * Pp / Pmax).toFixed(0)}% of peak (${n < ridge ? "memory-bound" : "compute-bound"}).\n` +
      `7B model, decode: each step reads 14 GB of weights → at most ${(BW * 1e12 / 14e9).toFixed(0)} steps/s, i.e. ~${(BW * 1e12 / 14e9 * B).toFixed(0)} tokens/s across the batch (ignoring KV cache).`;
  };
  [".b", ".n", ".gpu"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- KV cache calculator ---------- */
function initKV() {
  const w = $("#w-kv"); if (!w) return;
  let a = "gqa";
  const upd = () => {
    const L = +$(".L", w).value, h = +$(".h", w).value, ctx = 2 ** +$(".ctx", w).value, by = +$(".by", w).value, dh = 128;
    const gEl = $(".g", w); gEl.max = h; let g = Math.min(+gEl.value, h);
    if (a === "mha") g = h; if (a === "mqa") g = 1;
    $(".Lv", w).textContent = L; $(".hv", w).textContent = h; $(".gv", w).textContent = a === "mla" ? "—" : g; $(".ctxv", w).textContent = ctx.toLocaleString();
    const per = a === "mla" ? L * (512 + 64) * by : 2 * L * g * dh * by, mha = 2 * L * h * dh * by;
    const tot = per * ctx, fits = Math.floor(40e9 / tot);
    $(".out", w).textContent = (a === "mla" ? `MLA: one latent of 512 dims (+64 for decoupled RoPE keys) per token per layer\n` : `${a.toUpperCase()}: ${g} K/V head(s) shared by ${h} query heads, d_head = 128\n`) +
      `KV per token = ${a === "mla" ? `${L} × 576 × ${by}` : `2 × ${L} × ${g} × 128 × ${by}`} bytes = ${(per / 1024).toFixed(1)} KiB  (MHA would be ${(mha / 1024).toFixed(1)} KiB → saving ${(100 * (1 - per / mha)).toFixed(1)}%)\n` +
      `One ${ctx.toLocaleString()}-token sequence: ${(tot / 2 ** 30).toFixed(2)} GiB\n` +
      `With 40 GB left for KV cache: ${fits} concurrent sequence(s) of this length`;
  };
  [".L", ".h", ".g", ".ctx", ".by"].forEach(s => $(s, w).oninput = upd);
  radio(w, "button[data-a]", b => { a = b.dataset.a; upd(); }); upd();
}

/* ---------- PagedAttention ---------- */
function initPaged() {
  const w = $("#w-paged"); if (!w) return;
  let reqs = [];
  const CAP = 16384;
  const fresh = () => { reqs = Array.from({ length: 14 }, () => ({ p: 50 + Math.floor(Math.random() * 400), o: 20 + Math.floor(Math.random() ** 2 * 900) })); };
  const cols = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2", "#dc2626"];
  const draw = () => {
    const mx = +$(".mx", w).value, B = +$(".bs", w).value; $(".mxv", w).textContent = mx; $(".bsv", w).textContent = B;
    const sc = 760 / CAP; let A = "", usedA = 0, fitA = 0, posA = 0, Bh = "", posB = 0, fitB = 0, usedB = 0;
    reqs.forEach((r, i) => {
      const res = r.p + mx, real = r.p + r.o, col = cols[i % cols.length];
      if (posA + res <= CAP) { A += `<div style="position:absolute;left:${posA * sc}px;width:${res * sc}px;top:0;bottom:0;background:${col}33;border-left:1px solid #fff"><div style="width:${real / res * 100}%;height:100%;background:${col}"></div></div>`; posA += res; usedA += real; fitA++; }
      const blocks = Math.ceil(real / B) * B;
      if (posB + blocks <= CAP) { Bh += `<div style="position:absolute;left:${posB * sc}px;width:${blocks * sc}px;top:0;bottom:0;background:${col}55;border-left:1px solid #fff"><div style="width:${real / blocks * 100}%;height:100%;background:${col}"></div></div>`; posB += blocks; usedB += real; fitB++; }
    });
    const bar = h => `<div style="position:relative;height:26px;width:760px;max-width:100%;background:var(--soft);border-radius:4px;overflow:hidden;margin:3px 0">${h}</div>`;
    $(".memA", w).innerHTML = bar(A); $(".memB", w).innerHTML = bar(Bh);
    $(".out", w).textContent = `GPU KV budget: ${CAP.toLocaleString()} token slots. Solid = real tokens, faded = reserved but empty.\n` +
      `Contiguous: ${fitA}/${reqs.length} requests fit, ${(100 * usedA / (posA || 1)).toFixed(0)}% of reserved memory holds real tokens.\n` +
      `Paged (B = ${B}): ${fitB}/${reqs.length} requests fit, ${(100 * usedB / (posB || 1)).toFixed(0)}% utilisation (waste ≤ ${B - 1} slots per request).\n` +
      `Smaller B → less waste but a bigger block table; larger B → waste creeps back.`;
  };
  [".mx", ".bs"].forEach(s => $(s, w).oninput = draw);
  $(".new", w).onclick = () => { fresh(); draw(); }; fresh(); draw();
}

/* ---------- speculative decoding ---------- */
function initSpec() {
  const w = $("#w-spec"); if (!w) return;
  const toks = ["dogs", "love", "chasing", "after", "cars"], p = [0.8, 0.7, 0.9, 0.8, 0.7], q = [0.9, 0.8, 0.8, 0.3, 0.8];
  let rounds = 0, totTok = 0;
  $(".round", w).onclick = () => {
    let html = "", n = 0;
    for (let i = 0; i < 5; i++) {
      const pr = Math.min(1, q[i] / p[i]), u = Math.random();
      if (u < pr) { n++; html += `<span class="tok graded" title="u=${u.toFixed(2)} < ${pr.toFixed(2)}">${toks[i]} ✓ <small>${q[i] >= p[i] ? "q≥p" : "p=" + pr.toFixed(2) + ", u=" + u.toFixed(2)}</small></span>`; }
      else { html += `<span class="tok masked">${toks[i]} ✗ <small>accept p=${pr.toFixed(2)}, u=${u.toFixed(2)}</small></span><span class="tok target">resample from (q−p)₊</span>`; n++; break; }
      if (i === 4) { html += `<span class="tok ctx">+ bonus token from target</span>`; n++; }
    }
    rounds++; totTok += n;
    $(".trace", w).innerHTML = html + `<div class="small">This round: ${n} token(s) from ONE target forward pass. Average over ${rounds} round(s): ${(totTok / rounds).toFixed(2)} tokens/pass.</div>`;
  };
  $(".reset", w).onclick = () => { rounds = 0; totTok = 0; $(".trace", w).innerHTML = ""; };
  const c = $("canvas", w);
  const draw = () => {
    const al = +$(".al", w).value, ga = +$(".ga", w).value, cc = +$(".c", w).value;
    $(".alv", w).textContent = al.toFixed(2); $(".gav", w).textContent = ga; $(".cv", w).textContent = cc.toFixed(2);
    const tau = g => (1 - al ** (g + 1)) / (1 - al), sp = g => tau(g) / (g * cc + 1);
    const x = cv(c), L = 45, B = 28, Wd = c.width - L - 20, Ht = c.height - B - 12, G = 12;
    const vals = Array.from({ length: G }, (_, i) => sp(i + 1)), mx = Math.max(4, ...vals) * 1.1;
    x.fillStyle = mut(); x.font = "12px sans-serif"; x.strokeStyle = line();
    for (let v = 0; v <= mx; v += 1) { const y = 12 + Ht * (1 - v / mx); x.beginPath(); x.moveTo(L, y); x.lineTo(L + Wd, y); x.stroke(); x.fillText(v + "×", 12, y + 4); }
    vals.forEach((v, i) => { const bw = Wd / G - 6, px = L + i * Wd / G + 3, h = Ht * v / mx; x.fillStyle = i + 1 === ga ? "#d97706" : (v < 1 ? "#d64545" : "#93c5fd"); x.fillRect(px, 12 + Ht - h, bw, h); x.fillStyle = mut(); x.fillText("γ=" + (i + 1), px, c.height - 8); });
    const y1 = 12 + Ht * (1 - 1 / mx); x.strokeStyle = "#d64545"; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(L, y1); x.lineTo(L + Wd, y1); x.stroke(); x.setLineDash([]);
    const best = vals.indexOf(Math.max(...vals)) + 1;
    $(".out", w).textContent = `τ = (1 − α^(γ+1))/(1 − α) = ${tau(ga).toFixed(2)} tokens per target pass\nspeedup = τ/(γc + 1) = ${sp(ga).toFixed(2)}×   (best γ here: ${best}, ${Math.max(...vals).toFixed(2)}×)\n` +
      (sp(ga) < 1 ? "Slower than plain decoding: drafts are rejected too often for their cost." : al < 0.5 ? "Low acceptance: long drafts are mostly wasted work." : "High acceptance: drafting further pays off, until the draft cost catches up.");
  };
  [".al", ".ga", ".c"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

window.addEventListener("DOMContentLoaded", () => {
  [initMem, initOnline, initPipe, initRopeRel, initGAE, initAsync, initTTC, initFKL, initDecode, initMetrics, initRoofline, initKV, initPaged, initSpec].forEach(f => { try { f(); } catch (e) { console.error(f.name, e); } });
});

/* ================= Evaluation widgets (CME295 Lecture 7) ================= */

/* ---------- Cohen's kappa ---------- */
function initKappa() {
  const w = $("#w-kappa"); if (!w) return;
  const P = { real: [45, 5, 8, 42], lazy: [81, 9, 9, 1], coin: [25, 25, 25, 25], opp: [5, 45, 40, 10] };
  let m = P.lazy.slice();
  const build = () => {
    $(".tbl", w).innerHTML = `<table style="width:auto;font-size:14px"><tr><th></th><th>Rater 2: Good</th><th>Rater 2: Bad</th></tr>
      <tr><th>Rater 1: Good</th><td><input type="number" min="0" data-i="0" style="width:70px"></td><td><input type="number" min="0" data-i="1" style="width:70px"></td></tr>
      <tr><th>Rater 1: Bad</th><td><input type="number" min="0" data-i="2" style="width:70px"></td><td><input type="number" min="0" data-i="3" style="width:70px"></td></tr></table>`;
    $$(".tbl input", w).forEach(x => { x.value = m[+x.dataset.i]; x.oninput = () => { m[+x.dataset.i] = Math.max(0, +x.value || 0); calc(); }; });
    calc();
  };
  const calc = () => {
    const [a, b, c, d] = m, n = a + b + c + d || 1;
    const po = (a + d) / n, r1g = (a + b) / n, r2g = (a + c) / n, pe = r1g * r2g + (1 - r1g) * (1 - r2g);
    const k = pe === 1 ? 0 : (po - pe) / (1 - pe);
    const lab = k < 0 ? "worse than chance" : k < 0.2 ? "slight (≈ chance)" : k < 0.4 ? "fair" : k < 0.6 ? "moderate" : k < 0.8 ? "substantial" : "almost perfect";
    $(".out", w).textContent = `Observed agreement  p_o = (${a} + ${d}) / ${n} = ${po.toFixed(3)}\n` +
      `Rater 1 says Good ${(100 * r1g).toFixed(0)}%, rater 2 says Good ${(100 * r2g).toFixed(0)}%\n` +
      `Chance agreement    p_e = ${r1g.toFixed(2)}×${r2g.toFixed(2)} + ${(1 - r1g).toFixed(2)}×${(1 - r2g).toFixed(2)} = ${pe.toFixed(3)}\n` +
      `κ = (p_o − p_e)/(1 − p_e) = ${k.toFixed(3)}  → ${lab}` +
      (po > 0.75 && k < 0.2 ? `\nHigh raw agreement, but almost all of it is what two raters ignoring the text would get.` : "");
  };
  radio(w, "button[data-k]", bt => { m = P[bt.dataset.k].slice(); build(); }); build();
}

/* ---------- BLEU / ROUGE / METEOR ---------- */
function initNgram() {
  const w = $("#w-ngram"); if (!w) return;
  const ref0 = "a plush teddy bear can comfort a child during bedtime";
  const P = {
    same: ref0,
    para: "many youngsters rest more easily at night when they cuddle a gentle toy companion",
    salad: "bedtime during child a comfort can bear teddy plush a",
    short: "a teddy bear",
    repeat: "the the the the the the"
  };
  const tok = s => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);
  const grams = (t, n) => { const m = new Map(); for (let i = 0; i + n <= t.length; i++) { const g = t.slice(i, i + n).join(" "); m.set(g, (m.get(g) || 0) + 1); } return m; };
  const lcs = (a, b) => { const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; };
  const calc = () => {
    const r = tok($(".ref", w).value), c = tok($(".cand", w).value), N = +$(".N", w).value; $(".Nv", w).textContent = N;
    if (!r.length || !c.length) { $(".out", w).textContent = "Type a reference and an output."; return; }
    const ps = [], lines = [];
    for (let n = 1; n <= 4; n++) {
      const gc = grams(c, n), gr = grams(r, n); let match = 0, tot = 0;
      gc.forEach((v, g) => { tot += v; match += Math.min(v, gr.get(g) || 0); });
      const p = tot ? match / tot : 0; ps.push(p); lines.push(`p${n} = ${match}/${tot} = ${p.toFixed(3)}`);
    }
    const bp = Math.min(1, Math.exp(1 - r.length / c.length));
    const used = ps.slice(0, N), bleu = used.some(p => p === 0) ? 0 : bp * Math.exp(used.reduce((s, p) => s + Math.log(p), 0) / N);
    const rec = n => { const gc = grams(c, n), gr = grams(r, n); let m = 0, t = 0; gr.forEach((v, g) => { t += v; m += Math.min(v, gc.get(g) || 0); }); return t ? m / t : 0; };
    const L = lcs(r, c), rl = L / r.length, pl = L / c.length, fl = rl + pl ? 2 * rl * pl / (rl + pl) : 0;
    // METEOR (exact unigram matching, greedy left-to-right alignment)
    const usedR = new Array(r.length).fill(false), align = [];
    c.forEach((wd, i) => { const j = r.findIndex((x, k) => !usedR[k] && x === wd); if (j >= 0) { usedR[j] = true; align.push([i, j]); } });
    const um = align.length; let met = 0, chunks = 0, Pm = 0, Rm = 0, Fm = 0, pen = 0;
    if (um) {
      chunks = 1; for (let k = 1; k < um; k++) if (!(align[k][0] === align[k - 1][0] + 1 && align[k][1] === align[k - 1][1] + 1)) chunks++;
      Pm = um / c.length; Rm = um / r.length; const al = 0.9; Fm = Pm * Rm / (al * Pm + (1 - al) * Rm); pen = 0.5 * Math.pow(chunks / um, 3); met = Fm * (1 - pen);
    }
    $(".out", w).textContent = `Clipped n-gram precisions: ${lines.join("   ")}\n` +
      `Brevity penalty BP = min(1, e^(1 − ${r.length}/${c.length})) = ${bp.toFixed(3)}\n` +
      `BLEU-${N} = ${bleu.toFixed(3)}${used.some(p => p === 0) ? "   (some p_n = 0, so the geometric mean is 0: real toolkits add smoothing)" : ""}\n` +
      `ROUGE-1 recall = ${rec(1).toFixed(3)}   ROUGE-2 recall = ${rec(2).toFixed(3)}   ROUGE-L F1 = ${fl.toFixed(3)} (LCS = ${L} words)\n` +
      `METEOR (exact matches only): P = ${Pm.toFixed(2)}, R = ${Rm.toFixed(2)}, F_mean = ${Fm.toFixed(3)}, ${chunks} chunk(s) / ${um} matches → penalty ${pen.toFixed(3)} → ${met.toFixed(3)}`;
  };
  const set = k => { $(".ref", w).value = ref0; $(".cand", w).value = P[k]; calc(); };
  [".ref", ".cand", ".N"].forEach(s => $(s, w).oninput = calc);
  radio(w, "button[data-p]", bt => set(bt.dataset.p)); set("para");
}

/* ---------- biased LLM judge ---------- */
function initJudge() {
  const w = $("#w-judge"); if (!w) return;
  const upd = () => {
    const t = +$(".t", w).value, acc = +$(".acc", w).value, pos = +$(".pos", w).value, verb = +$(".verb", w).value;
    $(".tv", w).textContent = Math.round(100 * t) + "%"; $(".accv", w).textContent = acc.toFixed(2); $(".posv", w).textContent = pos.toFixed(2); $(".verbv", w).textContent = verb.toFixed(2);
    // exact expectations. Judge: w.p. pos picks slot 1; else w.p. verb picks B (longer); else picks the truly better one w.p. acc.
    const fair = t * acc + (1 - t) * (1 - acc);                 // P(says A) from content alone
    const rest = (1 - pos) * ((1 - verb) * fair);               // content-driven A votes
    const aFirst = pos + rest, bFirst = rest;                    // A shown first / B shown first
    const swapA = (aFirst + bFirst) / 2;
    const flip = pos;                                           // share of pairs whose verdict depends on order (slot-driven)
    const row = (lab, v, col) => `<div style="font-family:var(--mono);font-size:13px"><span style="display:inline-block;width:250px">${lab}</span>${hbar(v, col, 320)} ${(100 * v).toFixed(1)}%</div>`;
    $(".bars", w).innerHTML = row("truth: A better", t, "#2e9a52") + row("judge, A always shown first", aFirst, "#d97706") + row("judge, B always shown first", bFirst, "#d97706") + row("judge, both orders averaged", swapA, "#2563eb") + row("unbiased judge (same accuracy)", fair, "#9ca3af");
    $(".out", w).textContent = `Reported win rate for A swings from ${(100 * bFirst).toFixed(0)}% to ${(100 * aFirst).toFixed(0)}% just by changing the order.\n` +
      `Averaging both orders removes the position effect (${(100 * swapA).toFixed(1)}%), but not verbosity bias` + (verb > 0 ? `: B still gets ${(100 * verb * (1 - pos)).toFixed(0)}% of verdicts for being long.` : ".") +
      `\nAbout ${(100 * flip).toFixed(0)}% of verdicts flip when you swap: report those as ties.` +
      (acc < 0.75 ? `\nLow accuracy pulls every estimate toward 50%: calibrate the judge against human labels.` : "");
  };
  [".t", ".acc", ".pos", ".verb"].forEach(s => $(s, w).oninput = upd); upd();
}

/* ---------- agent trace diagnosis ---------- */
function initDiag() {
  const w = $("#w-diag"); if (!w) return;
  const M = ["Doesn't use a tool", "Hallucinates a tool", "Uses the wrong tool", "Wrong argument", "Tool: wrong response / error", "Tool: no response", "Response generation error"];
  const C = [
    { t: `user: Find a teddy bear shop near me!\ntools: find_teddy_bear(location), send_message(recipient, text), get_location()\nassistant → find_bear(location=(37.42,-122.17))\nruntime: ERROR unknown tool "find_bear"`, a: 1, e: "The model called a tool that doesn't exist. Causes: model too weak, illogical API names, unclear instructions → upgrade the model, rename the API, improve instructions." },
    { t: `user: Find a teddy bear shop near me!\ntools: find_teddy_bear(location), get_location()\nassistant → find_teddy_bear(location=(0,0))\nruntime: {"results": []}\nassistant: There are no teddy bear shops near you.`, a: 3, e: "The location could not be inferred from context, so the model made one up. Remedy: let it call get_location() first (a helper tool) or put the location in the context." },
    { t: `user: Find a teddy bear shop near me! (location: Palo Alto)\ntools: find_teddy_bear(location), send_message(recipient, text)\nassistant → send_message(recipient="LocalBusiness", text="may I buy a teddy bear?")`, a: 2, e: "A tool exists for the task but the model (or the tool router) picked another one. Remedy: retrain the router, SFT, or clarify the tool descriptions." },
    { t: `user: Find a teddy bear shop near me! (location: Palo Alto)\ntools: find_teddy_bear(location)\nassistant → find_teddy_bear(location=(37.44,-122.16))\nruntime: (nothing returned)\nassistant: The closest shop is "Bear Necessities" on University Ave!`, a: 5, e: "The tool returned nothing and the final answer was hallucinated. Remedy: always return something (even {}), and emit meaningful tool outputs." },
    { t: `user: Find a teddy bear shop near me! (location: Palo Alto)\ntools: find_teddy_bear(location)\nassistant: Sorry, I don't know where you can find one.`, a: 0, e: "The model answered directly without calling the available tool. Causes: tool router error, or the model doesn't know how to use the tool → retrain the router / SFT / better tool prompt." },
    { t: `user: Find a teddy bear shop near me! (location: Palo Alto)\nassistant → find_teddy_bear(location=(37.44,-122.16))\nruntime: { ...38 KB of store metadata, hours, inventory, reviews... "name": "Teddy's Toys" ... }\nassistant: I didn't find any teddy bear shop near you.`, a: 6, e: "The tool worked; the final answer contradicts it. Causes: weak grounding, the tool output spams the context window, or the format isn't meaningful → upgrade the synthesiser, trim the output, make it descriptive." },
    { t: `user: Find a teddy bear shop near me! (location: Palo Alto)\nassistant → find_teddy_bear(location=(37.44,-122.16))\nruntime: ValueError: could not parse coordinates\nassistant: Something went wrong, please try again.`, a: 4, e: "Arguments were fine; the backend failed. Remedy: fix the tool implementation (a legitimate error should say what is wrong)." }
  ];
  let i = 0;
  const show = () => {
    const c = C[i]; $(".cnt", w).textContent = `trace ${i + 1} / ${C.length}`; $(".trace", w).textContent = c.t; $(".out", w).textContent = "Which failure mode is this?";
    $(".opts", w).innerHTML = M.map((m, k) => `<button data-k="${k}">${m}</button>`).join("");
    $$(".opts button", w).forEach(b => b.onclick = () => {
      const ok = +b.dataset.k === c.a; b.classList.toggle("on", true);
      b.style.borderColor = ok ? "#2e9a52" : "#d64545";
      $(".out", w).textContent = (ok ? "✓ Right: " : `✗ Not quite. It's “${M[c.a]}”. `) + c.e;
    });
  };
  $(".prev", w).onclick = () => { i = (i + C.length - 1) % C.length; show(); };
  $(".next", w).onclick = () => { i = (i + 1) % C.length; show(); }; show();
}

/* ---------- AA-Omniscience abstention ---------- */
function initOmni() {
  const w = $("#w-omni"); if (!w) return;
  const c = $("canvas", w);
  const conf = kn => { const a = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { const u = rnd(), v = rnd(); a.push(Math.min(0.999, Math.max(0.001, kn + (u + v - 1) * 0.7))); } return a; };
  const score = (cs, th, over) => { let cor = 0, inc = 0, abs = 0; cs.forEach(p => { const acc = over ? Math.max(0, p - 0.25) : p; if (p >= th) { cor += acc; inc += 1 - acc; } else abs++; }); const n = cs.length; return { cor: cor / n, inc: inc / n, abs: abs / n, idx: (cor - inc) / n }; };
  const draw = () => {
    const kn = +$(".kn", w).value, th = +$(".th", w).value, over = $(".over", w).checked;
    $(".knv", w).textContent = kn.toFixed(2); $(".thv", w).textContent = th.toFixed(2);
    const cs = conf(kn), x = cv(c), L = 50, B = 30, Wd = c.width - L - 170, Ht = c.height - B - 15;
    const ths = Array.from({ length: 21 }, (_, i) => i / 20), S = ths.map(t => score(cs, t, over));
    const Y = v => 15 + Ht * (1 - (v + 1) / 2), X = t => L + t * Wd;
    x.strokeStyle = line(); x.fillStyle = mut(); x.font = "12px sans-serif";
    [-1, -0.5, 0, 0.5, 1].forEach(v => { x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(L + Wd, Y(v)); x.stroke(); x.fillText(v.toFixed(1), 14, Y(v) + 4); });
    [0, 0.25, 0.5, 0.75, 1].forEach(t => x.fillText(t.toFixed(2), X(t) - 12, c.height - 12));
    x.fillText("confidence threshold for answering", L + Wd / 2 - 90, c.height - 1);
    const ser = [["accuracy (wrong = 0)", "#9ca3af", s => s.cor], ["Omniscience score (+1/−1/0)", "#2563eb", s => s.idx], ["hallucination share", "#d64545", s => s.inc]];
    ser.forEach(([n, col, f], k) => { x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath(); S.forEach((s, i) => i ? x.lineTo(X(ths[i]), Y(f(s))) : x.moveTo(X(ths[i]), Y(f(s)))); x.stroke(); x.fillStyle = col; x.fillRect(L + Wd + 12, 20 + k * 20, 12, 12); x.fillStyle = ink(); x.fillText(n, L + Wd + 28, 30 + k * 20); });
    x.lineWidth = 1; x.strokeStyle = ink(); x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X(th), 15); x.lineTo(X(th), 15 + Ht); x.stroke(); x.setLineDash([]);
    const s = score(cs, th, over), best = ths[S.reduce((bi, v, i) => v.idx > S[bi].idx ? i : bi, 0)];
    $(".out", w).textContent = `Threshold ${th.toFixed(2)}: answers ${(100 * (1 - s.abs)).toFixed(0)}% of questions, correct ${(100 * s.cor).toFixed(1)}%, wrong ${(100 * s.inc).toFixed(1)}%, “I don't know” ${(100 * s.abs).toFixed(0)}%\n` +
      `Omniscience score = correct − wrong = ${(100 * s.idx).toFixed(1)}   (plain accuracy would be ${(100 * s.cor).toFixed(1)})\n` +
      `Best threshold here ≈ ${best.toFixed(2)}` + (over ? " (higher than 0.5: an overconfident model must discount its own confidence)." : " (≈ 0.5: answer only when more likely right than wrong).");
  };
  [".kn", ".th", ".over"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- index re-weighting ---------- */
function initIndex() {
  const w = $("#w-index"); if (!w) return;
  const M = [["Model Aurora", [72, 55, 60, 48], "#2563eb"], ["Model Basalt", [50, 70, 58, 52], "#d97706"], ["Model Cirrus", [58, 52, 78, 45], "#059669"], ["Model Delta", [55, 50, 52, 74], "#db2777"]];
  const upd = () => {
    const ws = ["wG", "wK", "wC", "wS"].map(k => +$("." + k, w).value); ["wG", "wK", "wC", "wS"].forEach((k, i) => $("." + k + "v", w).textContent = ws[i]);
    const tot = ws.reduce((a, b) => a + b, 0) || 1;
    const sc = M.map(([n, s, col]) => [n, s.reduce((a, v, i) => a + v * ws[i], 0) / tot, col, s]).sort((a, b) => b[1] - a[1]);
    $(".bars", w).innerHTML = sc.map(([n, v, col, s], r) => `<div style="font-family:var(--mono);font-size:13px"><span style="display:inline-block;width:150px">${r + 1}. ${n}</span>${hbar(v / 80, col, 320)} ${v.toFixed(1)} <span class="small">(G ${s[0]} · K ${s[1]} · C ${s[2]} · S ${s[3]})</span></div>`).join("");
    $(".out", w).textContent = `Weights: General ${(100 * ws[0] / tot).toFixed(0)}%, Knowledge ${(100 * ws[1] / tot).toFixed(0)}%, Coding ${(100 * ws[2] / tot).toFixed(0)}%, Science ${(100 * ws[3] / tot).toFixed(0)}%. #1 is ${sc[0][0]}.\nSame models, same benchmark scores: a different weighting crowns a different winner. Check the weights match your use case.`;
  };
  $$("input", w).forEach(x => x.oninput = upd); upd();
}

/* ---------- Pareto frontier ---------- */
function initPareto() {
  const w = $("#w-pareto"); if (!w) return;
  const c = $("canvas", w); const base = [[0.3, 38], [0.8, 45], [1.5, 52], [3, 50], [4, 61], [9, 66], [12, 60], [25, 72], [40, 70], [80, 74], [6, 42], [18, 55]];
  let pts;
  const L = 55, B = 35, lx0 = -1, lx1 = 2.2, y0 = 30, y1 = 80;
  const X = v => L + (Math.log10(v) - lx0) / (lx1 - lx0) * (c.width - L - 15), Y = v => 12 + (c.height - B - 12) * (1 - (v - y0) / (y1 - y0));
  const frontier = () => pts.filter(p => !pts.some(q => q !== p && q[0] <= p[0] && q[1] >= p[1] && (q[0] < p[0] || q[1] > p[1])));
  const draw = (msg) => {
    const x = cv(c); x.strokeStyle = line(); x.fillStyle = mut(); x.font = "12px sans-serif";
    for (let e = -1; e <= 2; e++) { x.beginPath(); x.moveTo(X(10 ** e), 12); x.lineTo(X(10 ** e), c.height - B); x.stroke(); x.fillText("$" + (10 ** e), X(10 ** e) - 10, c.height - B + 15); }
    for (let v = 30; v <= 80; v += 10) { x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(c.width - 15, Y(v)); x.stroke(); x.fillText(v, 25, Y(v) + 4); }
    x.fillText("cost per task (log scale) →", c.width / 2 - 70, c.height - 4); x.save(); x.translate(12, c.height / 2 + 30); x.rotate(-Math.PI / 2); x.fillText("quality index →", 0, 0); x.restore();
    const F = frontier().sort((a, b) => a[0] - b[0]);
    x.strokeStyle = "#2e9a52"; x.lineWidth = 2.5; x.beginPath(); F.forEach((p, i) => { if (i) { x.lineTo(X(p[0]), Y(F[i - 1][1])); } i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])); }); x.stroke(); x.lineWidth = 1;
    pts.forEach(p => { const on = F.includes(p); x.fillStyle = on ? "#2e9a52" : "#9ca3af"; x.beginPath(); x.arc(X(p[0]), Y(p[1]), p[2] ? 8 : 6, 0, 7); x.fill(); if (p[2]) { x.strokeStyle = ink(); x.stroke(); } });
    $(".out", w).textContent = `${F.length} of ${pts.length} models are on the frontier (green): nothing else is both cheaper and better.\nGrey models are dominated: for each, some green model gives more quality for less money.` + (msg ? "\n" + msg : "");
  };
  c.onclick = e => {
    const r = c.getBoundingClientRect(), px = (e.clientX - r.left) * c.width / r.width, py = (e.clientY - r.top) * c.height / r.height;
    const cost = 10 ** (lx0 + (px - L) / (c.width - L - 15) * (lx1 - lx0)), q = y0 + (1 - (py - 12) / (c.height - B - 12)) * (y1 - y0);
    if (px < L || q < y0 || q > y1) return;
    const before = frontier(); const p = [cost, q, true]; pts.push(p); const after = frontier(), on = after.includes(p);
    const dom = before.filter(o => !after.includes(o)).length;
    draw(`New model: $${cost.toFixed(2)}/task, quality ${q.toFixed(0)} → ${on ? `on the frontier${dom ? `, and it knocks ${dom} model(s) off it` : ""}` : "dominated: another model is cheaper and at least as good"}.`);
  };
  $(".reset", w).onclick = () => { pts = base.map(p => p.slice()); draw(); };
  pts = base.map(p => p.slice()); w._redraw = () => draw(); draw();
}

/* ---------- Elo arena ---------- */
function initElo() {
  const w = $("#w-elo"); if (!w) return;
  const names = ["Strong", "Good", "Lucky", "Weak"], truth = [1250, 1100, 1000, 750];
  let R, W, G, log = "";
  const reset = () => { R = [1000, 1000, 1000, 1000]; W = [0, 0, 0, 0]; G = [0, 0, 0, 0]; log = ""; };
  const E = (a, b) => 1 / (1 + Math.pow(10, (R[b] - R[a]) / 400));
  const play = (a, b, s) => {
    const K = +$(".K", w).value, ea = E(a, b), d = s - ea;
    R[a] += K * d; R[b] -= K * d; G[a]++; G[b]++; W[a] += s; W[b] += 1 - s;
    return `${names[a]} (E = ${ea.toFixed(2)}) vs ${names[b]}: S = ${s} → Δ = ${d >= 0 ? "+" : ""}${d.toFixed(2)}, ${names[a]} ${d >= 0 ? "+" : ""}${(K * d).toFixed(1)}, ${names[b]} ${d >= 0 ? "−" : "+"}${Math.abs(K * d).toFixed(1)}`;
  };
  const outcome = (a, b) => { const p = 1 / (1 + Math.pow(10, (truth[b] - truth[a]) / 400)); const u = Math.random(); return u < 0.1 ? 0.5 : (Math.random() < p ? 1 : 0); };
  const pair = () => {
    if ($(".sched", w).value === "easy" && Math.random() < 0.5) return Math.random() < 0.5 ? [2, 3] : [3, 2];
    let a = Math.floor(Math.random() * 4), b; do b = Math.floor(Math.random() * 4); while (b === a);
    if ($(".sched", w).value === "easy" && (a === 2 || b === 2)) return [2, 3];
    return [a, b];
  };
  const draw = () => {
    $(".Kv", w).textContent = $(".K", w).value;
    const order = [0, 1, 2, 3].sort((a, b) => R[b] - R[a]);
    $(".tbl", w).innerHTML = `<table style="width:auto;font-size:14px;font-family:var(--mono)"><tr><th>model</th><th>Elo</th><th>games</th><th>raw win rate</th><th>hidden true strength</th></tr>` +
      order.map(i => `<tr><td>${names[i]}</td><td><b>${R[i].toFixed(0)}</b></td><td>${G[i]}</td><td>${G[i] ? (100 * W[i] / G[i]).toFixed(0) + "%" : "—"}</td><td>${truth[i]}</td></tr>`).join("") + "</table>";
    $(".out", w).textContent = log || "Play some battles. Outcomes are sampled from the hidden strengths (10% ties).";
  };
  const opts = names.map((n, i) => `<option value="${i}">${n}</option>`).join("");
  $(".ma", w).innerHTML = opts; $(".mb", w).innerHTML = opts; $(".mb", w).value = 3;
  $(".one", w).onclick = () => { const [a, b] = pair(); log = play(a, b, outcome(a, b)); draw(); };
  $(".many", w).onclick = () => {
    for (let i = 0; i < 200; i++) { const [a, b] = pair(); play(a, b, outcome(a, b)); }
    log = "200 battles played." + ($(".sched", w).value === "easy" ? `\n“Lucky” mostly beats “Weak”, so its raw win rate is inflated (${(100 * W[2] / Math.max(1, G[2])).toFixed(0)}%), but Elo only rewards wins beyond expectation: its rating stays near its true level.` : "\nRatings drift toward the hidden strengths; their gaps, not absolute values, are what matter.");
    draw();
  };
  $(".reset", w).onclick = () => { reset(); draw(); };
  $$("button[data-r]", w).forEach(b => b.onclick = () => { const a = +$(".ma", w).value, c = +$(".mb", w).value; if (a === c) { log = "Pick two different models."; draw(); return; } log = play(a, c, +b.dataset.r); draw(); });
  $(".K", w).oninput = draw; reset(); draw();
}

window.addEventListener("DOMContentLoaded", () => {
  [initKappa, initNgram, initJudge, initDiag, initOmni, initIndex, initPareto, initElo].forEach(f => { try { f(); } catch (e) { console.error(f.name, e); } });
});

/* ================= Architecture, training, quantization, safety widgets ================= */
const seeded = s0 => { let s = s0 >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const gauss = r => { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

/* ---------- attention scaling ---------- */
function initAttn() {
  const w = $("#w-attn"); if (!w) return;
  let seed = 3;
  const upd = () => {
    const d = 2 ** +$(".d", w).value, sc = $(".sc", w).checked; $(".dv", w).textContent = d;
    const r = seeded(seed), q = Array.from({ length: d }, () => gauss(r));
    const keys = Array.from({ length: 8 }, () => Array.from({ length: d }, () => gauss(r)));
    const s = keys.map(k => k.reduce((a, v, i) => a + v * q[i], 0) / (sc ? Math.sqrt(d) : 1));
    const m = Math.max(...s), e = s.map(x => Math.exp(x - m)), Z = e.reduce((a, b) => a + b, 0), p = e.map(x => x / Z);
    const H = -p.reduce((a, x) => a + (x > 0 ? x * Math.log(x) : 0), 0), sd = Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length);
    const grad = p.reduce((a, x) => a + x * (1 - x), 0);
    $(".bars", w).innerHTML = p.map((x, i) => `<div style="font-family:var(--mono);font-size:13px"><span style="display:inline-block;width:150px">key ${i + 1}: score ${s[i].toFixed(1)}</span>${hbar(x, "#2563eb", 300)} ${(100 * x).toFixed(1)}%</div>`).join("");
    $(".out", w).textContent = `Score spread (RMS) = ${sd.toFixed(2)}  (≈ ${sc ? "1" : "√d_k = " + Math.sqrt(d).toFixed(1)})\n` +
      `Largest weight ${(100 * Math.max(...p)).toFixed(1)}%, entropy ${H.toFixed(2)} nats (uniform over 8 = ${Math.log(8).toFixed(2)})\n` +
      `Softmax gradient size Σ p(1−p) = ${grad.toFixed(3)}  ${grad < 0.1 ? "← nearly zero: saturated, learning stalls" : "← healthy"}`;
  };
  [".d", ".sc"].forEach(x => $(x, w).oninput = upd); $(".rnd", w).onclick = () => { seed = Math.floor(Math.random() * 1e6) + 1; upd(); }; upd();
}

/* ---------- parameter / FLOP calculator ---------- */
function initParams() {
  const w = $("#w-params"); if (!w) return;
  const M = { gpt2: [12, 768, 12, 12, 3072, 0, 50257, 1], l8: [32, 4096, 32, 8, 14336, 1, 128256, 0], l70: [80, 8192, 64, 8, 28672, 1, 128256, 0] };
  const f = [".L", ".d", ".h", ".kv", ".f", ".glu", ".V", ".tie"];
  const set = k => { M[k].forEach((v, i) => { const el = $(f[i], w); if (el.type === "checkbox") el.checked = !!v; else el.value = v; }); upd(); };
  const upd = () => {
    const [L, d, h, kv, fh, , V] = f.map(s => +$(s, w).value), glu = $(".glu", w).checked, tie = $(".tie", w).checked;
    const dh = d / h, attn = 2 * d * d + 2 * d * kv * dh, ffn = (glu ? 3 : 2) * d * fh, layer = attn + ffn;
    const emb = V * d * (tie ? 1 : 2), N = L * layer + emb, Nb = N / 1e9;
    const kvb = 2 * L * kv * dh * 2;
    $(".out", w).textContent = `Per layer: attention ${(attn / 1e6).toFixed(1)}M (Q,O: 2d² + K,V: 2·d·${kv}·${dh}) + FFN ${(ffn / 1e6).toFixed(1)}M = ${(layer / 1e6).toFixed(1)}M\n` +
      `${L} layers: ${(L * layer / 1e9).toFixed(2)}B + embeddings ${(emb / 1e9).toFixed(2)}B ${tie ? "(tied)" : "(input + output)"} = ${Nb.toFixed(2)}B parameters\n` +
      `Forward ≈ 2N = ${(2 * N / 1e9).toFixed(1)} GFLOPs/token · training ≈ 6N = ${(6 * N / 1e9).toFixed(1)} GFLOPs/token → 15T tokens ≈ ${(6 * N * 15e12).toExponential(1)} FLOPs\n` +
      `Weights: BF16 ${(2 * Nb).toFixed(1)} GB · INT4 ${(0.5 * Nb).toFixed(1)} GB · Adam training state ≈ ${(16 * Nb).toFixed(0)} GB\n` +
      `KV cache: ${(kvb / 1024).toFixed(0)} KiB/token → ${(kvb * 32768 / 2 ** 30).toFixed(1)} GiB for one 32K-token sequence`;
  };
  f.forEach(s => $(s, w).oninput = upd); radio(w, "button[data-m]", b => set(b.dataset.m)); set("l8");
}

/* ---------- MoE routing ---------- */
function initMoE() {
  const w = $("#w-moe"); if (!w) return;
  let seed = 11; const E = 8, T = 64;
  const cols = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2", "#dc2626", "#65a30d"];
  const upd = () => {
    const sk = +$(".sk", w).value, k = +$(".k", w).value, cf = +$(".cf", w).value;
    $(".skv", w).textContent = sk.toFixed(1); $(".kv", w).textContent = k; $(".cfv", w).textContent = cf.toFixed(2);
    const r = seeded(seed), pref = Array.from({ length: E }, (_, i) => -sk * i / (E - 1) * 2);
    const load = new Array(E).fill(0), Psum = new Array(E).fill(0); const cap = Math.floor(cf * T * k / E); let dropped = 0;
    for (let t = 0; t < T; t++) {
      const lg = pref.map(p => p + gauss(r)), m = Math.max(...lg), e = lg.map(x => Math.exp(x - m)), Z = e.reduce((a, b) => a + b, 0), g = e.map(x => x / Z);
      g.forEach((x, i) => Psum[i] += x / T);
      const top = g.map((x, i) => i).sort((a, b) => g[b] - g[a]).slice(0, k);
      top.forEach(i => { if (load[i] < cap) load[i]++; else { dropped++; load[i]++; } });
    }
    const f = load.map(x => x / (T * k)), aux = E * f.reduce((a, x, i) => a + x * Psum[i], 0);
    const mx = Math.max(cap, ...load);
    $(".bars", w).innerHTML = load.map((x, i) => `<div style="font-family:var(--mono);font-size:13px;display:flex;align-items:center;gap:6px"><span style="width:80px">expert ${i + 1}</span><div style="position:relative;width:340px;height:14px;background:var(--soft);border-radius:3px"><div style="width:${Math.min(x, cap) / mx * 340}px;height:100%;background:${cols[i]};border-radius:3px"></div>${x > cap ? `<div style="position:absolute;left:${cap / mx * 340}px;top:0;height:100%;width:${(x - cap) / mx * 340}px;background:#fca5a5"></div>` : ""}<div style="position:absolute;left:${cap / mx * 340}px;top:-3px;bottom:-3px;border-left:2px dashed #dc2626"></div></div><span>${x}${x > cap ? ` (${x - cap} dropped)` : ""}</span></div>`).join("");
    $(".out", w).textContent = `${T} tokens × top-${k} = ${T * k} assignments; capacity per expert = CF·T·k/E = ${cap} (dashed line).\n` +
      `Dropped (overflow, skip the layer via the residual): ${dropped} (${(100 * dropped / (T * k)).toFixed(0)}%).\n` +
      `Load-balancing loss E·Σ fᵢPᵢ = ${aux.toFixed(2)}  (1.00 = perfectly balanced). Lower the imbalance to see what the aux loss is pushing toward.`;
  };
  [".sk", ".k", ".cf"].forEach(x => $(x, w).oninput = upd); $(".rnd", w).onclick = () => { seed = Math.floor(Math.random() * 1e6) + 1; upd(); }; upd();
}

/* ---------- LR schedules ---------- */
function initLR() {
  const w = $("#w-lr"); if (!w) return;
  const c = $("canvas", w);
  const draw = () => {
    const wu = +$(".wu", w).value / 100, dc = +$(".dc", w).value / 100, fl = +$(".fl", w).value;
    $(".wuv", w).textContent = Math.round(wu * 100) + "%"; $(".dcv", w).textContent = Math.round(dc * 100) + "%"; $(".flv", w).textContent = Math.round(fl * 100) + "% of peak";
    const cos = x => x < wu ? x / wu : fl + (1 - fl) * 0.5 * (1 + Math.cos(Math.PI * (x - wu) / (1 - wu)));
    const wsd = x => x < wu ? x / wu : x < 1 - dc ? 1 : fl + (1 - fl) * (1 - (x - (1 - dc)) / dc);
    const lin = x => x < wu ? x / wu : 1 - (1 - fl) * (x - wu) / (1 - wu);
    const x = cv(c), L = 45, B = 25, Wd = c.width - L - 170, Ht = c.height - B - 15;
    x.strokeStyle = line(); x.fillStyle = mut(); x.font = "12px sans-serif";
    [0, 0.5, 1].forEach(v => { const y = 15 + Ht * (1 - v); x.beginPath(); x.moveTo(L, y); x.lineTo(L + Wd, y); x.stroke(); x.fillText(v === 1 ? "peak" : v, 8, y + 4); });
    x.fillText("training progress →", L + Wd / 2 - 50, c.height - 6);
    [["cosine", "#2563eb", cos], ["WSD (warmup-stable-decay)", "#d97706", wsd], ["linear decay", "#9ca3af", lin]].forEach(([n, col, fn], k) => {
      x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath(); for (let i = 0; i <= 300; i++) { const p = i / 300, px = L + p * Wd, py = 15 + Ht * (1 - fn(p)); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
      x.fillStyle = col; x.fillRect(L + Wd + 12, 20 + k * 20, 12, 12); x.fillStyle = ink(); x.fillText(n, L + Wd + 28, 30 + k * 20);
    }); x.lineWidth = 1;
    const area = fn => { let s = 0; for (let i = 0; i < 1000; i++) s += fn(i / 1000); return s / 1000; };
    $(".out", w).textContent = `Average LR over the run: cosine ${(100 * area(cos)).toFixed(0)}%, WSD ${(100 * area(wsd)).toFixed(0)}%, linear ${(100 * area(lin)).toFixed(0)}% of peak.\n` +
      `WSD stays at the peak longest; the loss drops sharply during its short final decay. Any checkpoint from the stable phase can be decayed later, so you can extend training without restarting the schedule.`;
  };
  [".wu", ".dc", ".fl"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- static vs continuous batching ---------- */
function initBatch() {
  const w = $("#w-batch"); if (!w) return;
  let seed = 5;
  const upd = () => {
    const B = +$(".B", w).value, sp = +$(".sp", w).value; $(".Bv", w).textContent = B; $(".spv", w).textContent = sp.toFixed(1);
    const r = seeded(seed), R = 16, len = Array.from({ length: R }, () => Math.max(1, Math.round(8 * (1 - sp) + 8 * sp * (0.2 + 1.8 * r() * r()))));
    // static: groups of B, each group runs max(len) steps
    const sSlots = Array.from({ length: B }, () => []); let tS = 0;
    for (let g = 0; g < R; g += B) { const grp = len.slice(g, g + B), mx = Math.max(...grp); grp.forEach((l, j) => sSlots[j].push([tS, l, g + j, mx])); tS += mx; }
    // continuous: each slot takes the next request when free
    const cSlots = Array.from({ length: B }, () => []), free = new Array(B).fill(0); let next = 0;
    while (next < R) { const j = free.indexOf(Math.min(...free)); cSlots[j].push([free[j], len[next], next, len[next]]); free[j] += len[next]; next++; }
    const tC = Math.max(...free), tot = len.reduce((a, b) => a + b, 0), sc = Math.min(12, 640 / Math.max(tS, tC));
    const cols = ["#93c5fd", "#fdba74", "#86efac", "#f9a8d4", "#c4b5fd", "#67e8f9", "#fca5a5", "#bef264"];
    const lane = (slots, T) => slots.map((s, j) => `<div style="display:flex;align-items:center;gap:6px;margin:2px 0;font-family:var(--mono);font-size:11px"><span style="width:52px">slot ${j + 1}</span><div style="position:relative;height:18px;width:${T * sc}px;background:var(--soft);border-radius:3px">` +
      s.map(([a, l, id, mx]) => `<div title="request ${id + 1}" style="position:absolute;left:${a * sc}px;width:${l * sc - 1}px;top:0;bottom:0;background:${cols[id % 8]};border-radius:2px;font-size:9px;color:#123;overflow:hidden">${id + 1}</div>` + (mx > l ? `<div style="position:absolute;left:${(a + l) * sc}px;width:${(mx - l) * sc - 1}px;top:0;bottom:0;background:repeating-linear-gradient(45deg,#ddd,#ddd 3px,transparent 3px,transparent 6px)"></div>` : "")).join("") + "</div></div>").join("");
    $(".lanes", w).innerHTML = `<div class="small">Static batching (hatched = slot idle, waiting for the longest request in its batch)</div>${lane(sSlots, tS)}<div class="small" style="margin-top:6px">Continuous batching (a new request joins as soon as a slot frees up)</div>${lane(cSlots, tC)}`;
    $(".out", w).textContent = `${R} requests, ${tot} output tokens in total.\nStatic: ${tS} steps, slot utilisation ${(100 * tot / (tS * B)).toFixed(0)}%.  Continuous: ${tC} steps, utilisation ${(100 * tot / (tC * B)).toFixed(0)}%  → ${(tS / tC).toFixed(2)}× faster.\nThe more output lengths vary, the bigger the win.`;
  };
  [".B", ".sp"].forEach(s => $(s, w).oninput = upd); $(".rnd", w).onclick = () => { seed = Math.floor(Math.random() * 1e6) + 1; upd(); }; upd();
}

/* ---------- quantization ---------- */
function initQuant() {
  const w = $("#w-quant"); if (!w) return;
  const c = $("canvas", w); let seed = 9;
  const draw = () => {
    const b = +$(".b", w).value, G = +$(".g", w).value, ol = $(".ol", w).checked; $(".bv", w).textContent = b;
    const r = seeded(seed), n = 128, wts = Array.from({ length: n }, () => 0.02 * gauss(r)); if (ol) wts[37] = 0.4;
    const g = G || n, lv = 2 ** (b - 1) - 1, q = new Array(n);
    for (let s = 0; s < n; s += g) { const blk = wts.slice(s, s + g), sc = Math.max(...blk.map(Math.abs)) / lv || 1; blk.forEach((v, i) => q[s + i] = Math.round(v / sc) * sc); }
    const err = wts.map((v, i) => v - q[i]), mse = err.reduce((a, e) => a + e * e, 0) / n, sig = wts.reduce((a, v) => a + v * v, 0) / n;
    const zeroed = wts.filter((v, i) => v !== 0 && q[i] === 0).length;
    const x = cv(c), H = c.height, mid = H / 2, ys = (H / 2 - 10) / (ol ? 0.42 : 0.07), bw = c.width / n;
    x.strokeStyle = line(); x.beginPath(); x.moveTo(0, mid); x.lineTo(c.width, mid); x.stroke();
    if (G) { x.strokeStyle = "#d9770688"; for (let s = g; s < n; s += g) { x.beginPath(); x.moveTo(s * bw, 0); x.lineTo(s * bw, H); x.stroke(); } }
    wts.forEach((v, i) => { x.fillStyle = "#93c5fd"; x.fillRect(i * bw + 1, Math.min(mid, mid - v * ys), bw - 2, Math.abs(v * ys)); x.fillStyle = "#1d4ed8"; x.fillRect(i * bw + 1, mid - q[i] * ys - 1, bw - 2, 2); });
    x.fillStyle = ink(); x.font = "12px sans-serif"; x.fillText("light bars = original weights, dark ticks = quantized values" + (ol ? " (the outlier is clipped by the axis)" : ""), 8, 14);
    const bits = b + (G ? 16 / g : 0);
    $(".out", w).textContent = `${b}-bit symmetric, ${G ? `one FP16 scale per ${g} weights` : "one scale for the whole row"} → ${bits.toFixed(2)} bits/weight effective\n` +
      `Signal-to-noise ${(10 * Math.log10(sig / mse)).toFixed(1)} dB · ${zeroed} of ${n} weights rounded to exactly 0` +
      (ol && !G ? "\nThe single outlier sets the scale for everyone: most weights collapse to 0 or ±1 level. Try groups." : ol ? "\nGroups confine the outlier's damage to its own block." : "");
  };
  [".b", ".g", ".ol"].forEach(s => $(s, w).oninput = draw); $(".rnd", w).onclick = () => { seed = Math.floor(Math.random() * 1e6) + 1; draw(); }; w._redraw = draw; draw();
}

/* ---------- calibration ---------- */
function initCalib() {
  const w = $("#w-calib"); if (!w) return;
  const c = $("canvas", w);
  const data = (() => { const r = seeded(21), a = []; for (let i = 0; i < 3000; i++) { const z = gauss(r) * 1.2 + 0.6; const pTrue = 1 / (1 + Math.exp(-z)); a.push([z, r() < pTrue]); } return a; })();
  const stats = (oc, T) => {
    const bins = Array.from({ length: 10 }, () => [0, 0, 0]);
    data.forEach(([z, y]) => { const conf0 = 1 / (1 + Math.exp(-z * oc / T)); const pred = conf0 >= 0.5, conf = pred ? conf0 : 1 - conf0, ok = pred === y; const b = Math.min(9, Math.floor(conf * 10)); bins[b][0]++; bins[b][1] += ok; bins[b][2] += conf; });
    let ece = 0; bins.forEach(([n, k, s]) => { if (n) ece += n / data.length * Math.abs(k / n - s / n); });
    return { bins, ece };
  };
  const draw = () => {
    const oc = +$(".oc", w).value, T = +$(".T", w).value; $(".ocv", w).textContent = oc.toFixed(1) + "×"; $(".Tv", w).textContent = T.toFixed(1);
    const { bins, ece } = stats(oc, T), x = cv(c), L = 50, B = 30, S = Math.min(c.height - B - 15, 220);
    x.strokeStyle = line(); x.strokeRect(L, 15, S, S); x.setLineDash([4, 4]); x.beginPath(); x.moveTo(L, 15 + S); x.lineTo(L + S, 15); x.stroke(); x.setLineDash([]);
    bins.forEach(([n, k, s], i) => { if (!n) return; const acc = k / n, bx = L + i / 10 * S; x.fillStyle = "#2563eb"; x.fillRect(bx + 2, 15 + S * (1 - acc), S / 10 - 4, S * acc); x.fillStyle = "rgba(220,38,38,.35)"; const cf = s / n; x.fillRect(bx + 2, 15 + S * (1 - Math.max(acc, cf)), S / 10 - 4, S * Math.abs(cf - acc)); });
    x.fillStyle = mut(); x.font = "12px sans-serif"; x.fillText("confidence →", L + S / 2 - 35, c.height - 8); x.fillText("accuracy", 2, 25);
    x.fillStyle = ink(); x.fillText("blue = accuracy per confidence bin", L + S + 20, 40); x.fillStyle = "#dc2626"; x.fillText("red = gap to perfect calibration (diagonal)", L + S + 20, 60);
    x.fillStyle = ink(); x.font = "16px sans-serif"; x.fillText(`ECE = ${(100 * ece).toFixed(1)}%`, L + S + 20, 100);
    $(".out", w).textContent = `Logits multiplied by ${oc.toFixed(1)} (overconfidence, as after RLHF), then divided by T = ${T.toFixed(1)}.\nECE = ${(100 * ece).toFixed(1)}%. ` + (Math.abs(oc / T - 1) < 0.15 ? "Calibrated: confidence matches accuracy. Accuracy never changed; only the confidences did." : oc / T > 1 ? "Overconfident: bars sit below the diagonal." : "Underconfident: bars sit above the diagonal.");
  };
  $(".fit", w).onclick = () => { const oc = +$(".oc", w).value; let best = [1, 9]; for (let T = 0.5; T <= 3.001; T += 0.1) { const e = stats(oc, T).ece; if (e < best[1]) best = [T, e]; } $(".T", w).value = best[0].toFixed(1); draw(); };
  [".oc", ".T"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- watermark ---------- */
function initWM() {
  const w = $("#w-wm"); if (!w) return;
  let seed = 17;
  const upd = () => {
    const T = +$(".T", w).value, g = +$(".g", w).value, dl = +$(".dl", w).value, pa = +$(".pa", w).value;
    $(".Tv", w).textContent = T; $(".gv", w).textContent = g.toFixed(2); $(".dlv", w).textContent = dl.toFixed(1); $(".pav", w).textContent = Math.round(pa * 100) + "%";
    const r = seeded(seed), pg = g * Math.exp(dl) / (g * Math.exp(dl) + 1 - g);
    let G = 0; const show = [];
    for (let i = 0; i < T; i++) { const para = r() < pa, green = r() < (para ? g : pg); G += green; if (i < 60) show.push(green); }
    const z = (G - g * T) / Math.sqrt(T * g * (1 - g));
    $(".toks", w).innerHTML = show.map(x => `<span style="display:inline-block;width:14px;height:14px;margin:1px;border-radius:3px;background:${x ? "#22c55e" : "#ef4444"}"></span>`).join("") + (T > 60 ? ` <span class="small">… first 60 of ${T} tokens</span>` : "");
    $(".out", w).textContent = `With δ = ${dl}, a green token is chosen with probability ≈ ${pg.toFixed(2)} (vs γ = ${g.toFixed(2)} for human text).\n` +
      `Green tokens: ${G} of ${T} (expected by chance: ${(g * T).toFixed(1)})\nz = (${G} − ${(g * T).toFixed(1)}) / √(${T}·${g.toFixed(2)}·${(1 - g).toFixed(2)}) = ${z.toFixed(2)}  → ${z > 4 ? "watermark detected (z > 4)" : "not detected"}`;
  };
  [".T", ".g", ".dl", ".pa"].forEach(s => $(s, w).oninput = upd); $(".rnd", w).onclick = () => { seed = Math.floor(Math.random() * 1e6) + 1; upd(); }; upd();
}

window.addEventListener("DOMContentLoaded", () => {
  [initAttn, initParams, initMoE, initLR, initBatch, initQuant, initCalib, initWM].forEach(f => { try { f(); } catch (e) { console.error(f.name, e); } });
});

/* ================= Checkpointing, LLMOps, alignment and fairness widgets ================= */
const Phi = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x / 2); return 0.5 * (1 + (x >= 0 ? y : -y)); };
const gib = b => (b / 2 ** 30).toFixed(1) + " GiB";

/* ---------- activation checkpointing ---------- */
function initCkpt() {
  const w = $("#w-ckpt"); if (!w) return;
  const upd = () => {
    const L = +$(".L", w).value, k = Math.min(+$(".k", w).value, L), s = 2 ** +$(".n", w).value, sel = $(".sel", w).checked, h = 4096, a = 32;
    $(".Lv", w).textContent = L; $(".kv", w).textContent = k; $(".nv", w).textContent = s.toLocaleString();
    const lin = 34 * s * h, att = 5 * a * s * s, per = lin + att, inp = 2 * s * h;   // bytes per layer, batch 1 (Korthikanti et al.)
    const none = L * per, full = Math.ceil(L / k) * inp + k * per, rk = Math.max(1, Math.round(Math.sqrt(L))), sq = Math.ceil(L / rk) * inp + rk * per, selm = L * lin;
    const fwd = 24 * s * h * h + 4 * s * s * h, ovFull = (1 - (k >= L ? 1 : 0)) / 3, ovSel = 4 * s * s * h / (3 * fwd);
    const rows = [["no checkpointing", none, 0, "#9ca3af"], [`checkpoint every ${k} layers`, full, ovFull, "#2563eb"], [`√L rule (every ${rk})`, sq, ovFull, "#7c3aed"], ["selective (recompute attention only)", selm, ovSel, "#059669"]];
    const mx = Math.max(...rows.map(r => r[1]));
    $(".bars", w).innerHTML = rows.map(([n, m, o, c]) => `<div style="font-family:var(--mono);font-size:13px"><span style="display:inline-block;width:280px">${n}</span>${hbar(m / mx, c, 260)} ${gib(m)} · +${(100 * o).toFixed(0)}% compute</div>`).join("");
    $(".out", w).textContent = `Per layer (hidden 4096, 32 heads, batch 1, BF16): linear parts ${gib(lin)}, attention scores ${gib(att)}.\n` +
      `${att > lin ? "At this length the n² attention term dominates, so selective recomputation saves most of the memory for little compute." : "At this length the linear term dominates; selective recomputation saves little, full checkpointing saves more."}\n` +
      (sel ? `Selective: ${gib(selm)} vs ${gib(none)} without checkpointing, for about +${(100 * ovSel).toFixed(1)}% compute.` : `Every ${k} layers: ${gib(full)} (${(100 * full / none).toFixed(0)}% of the original) for about +33% compute.`);
  };
  [".L", ".k", ".n", ".sel"].forEach(x => $(x, w).oninput = upd); upd();
}

/* ---------- API vs self-host break-even ---------- */
function initBreakeven() {
  const w = $("#w-breakeven"); if (!w) return;
  const c = $("canvas", w);
  const cost = (Md, api, gpu, tps, ming, eng) => {
    const apiC = Md * 30 * api, peak = Md * 1e6 / 86400 * 3, G = Math.max(ming, Math.ceil(peak / tps));
    return { apiC, G, selfC: G * gpu * 730 + eng, util: Md * 1e6 / 86400 / (G * tps) };
  };
  const draw = () => {
    const Md = 10 ** +$(".tok", w).value, api = +$(".api", w).value, gpu = +$(".gpu", w).value, tps = +$(".tps", w).value, ming = +$(".ming", w).value, eng = +$(".eng", w).value;
    $(".tokv", w).textContent = Md >= 1000 ? (Md / 1000).toFixed(1) + "B" : Md.toFixed(Md < 10 ? 1 : 0) + "M"; $(".apiv", w).textContent = "$" + api.toFixed(1); $(".gpuv", w).textContent = "$" + gpu; $(".tpsv", w).textContent = tps; $(".mingv", w).textContent = ming; $(".engv", w).textContent = "$" + eng.toLocaleString();
    const x = cv(c), L = 70, B = 30, Wd = c.width - L - 20, Ht = c.height - B - 20, xs = v => L + v / 4 * Wd;
    const pts = []; for (let i = 0; i <= 200; i++) { const lv = i / 50, r = cost(10 ** lv, api, gpu, tps, ming, eng); pts.push([lv, r.apiC, r.selfC]); }
    const ymax = Math.log10(Math.max(...pts.map(p => Math.max(p[1], p[2])))), ymin = Math.log10(Math.max(10, Math.min(...pts.map(p => Math.min(p[1], p[2])))));
    const ys = v => 15 + Ht * (1 - (Math.log10(Math.max(v, 10)) - ymin) / (ymax - ymin));
    x.strokeStyle = line(); x.fillStyle = mut(); x.font = "12px sans-serif";
    for (let e = Math.ceil(ymin); e <= ymax; e++) { const y = ys(10 ** e); x.beginPath(); x.moveTo(L, y); x.lineTo(L + Wd, y); x.stroke(); x.fillText("$" + (10 ** e >= 1e6 ? 10 ** (e - 6) + "M" : 10 ** e >= 1e3 ? 10 ** (e - 3) + "K" : 10 ** e), 6, y + 4); }
    ["1M", "10M", "100M", "1B", "10B"].forEach((t, i) => x.fillText(t, xs(i) - 10, c.height - 10)); x.fillText("x: tokens/day · y: cost per month (log scales)", L + Wd - 260, 12);
    [[1, "#2563eb", "API"], [2, "#d97706", "self-hosted"]].forEach(([j, col, n], q) => { x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(xs(p[0]), ys(p[j])) : x.moveTo(xs(p[0]), ys(p[j]))); x.stroke(); x.fillStyle = col; x.fillText(n, L + 10, 30 + q * 16); }); x.lineWidth = 1;
    const lv = Math.log10(Md); x.strokeStyle = ink(); x.setLineDash([4, 4]); x.beginPath(); x.moveTo(xs(lv), 15); x.lineTo(xs(lv), 15 + Ht); x.stroke(); x.setLineDash([]);
    const r = cost(Md, api, gpu, tps, ming, eng), be = pts.find(p => p[2] < p[1]);
    $(".out", w).textContent = `API: $${Math.round(r.apiC).toLocaleString()}/month.  Self-hosted: ${r.G} GPU(s) sized for 3× average traffic at peak = $${Math.round(r.selfC).toLocaleString()}/month (average GPU utilisation ${(100 * r.util).toFixed(0)}%).\n` +
      (r.selfC < r.apiC ? `Self-hosting is ${(r.apiC / r.selfC).toFixed(1)}× cheaper here.` : `The API is ${(r.selfC / r.apiC).toFixed(1)}× cheaper here.`) + (be ? ` Break-even ≈ ${(10 ** be[0]).toFixed(0)}M tokens/day with these settings.` : " Self-hosting never breaks even in this range.") +
      `\nCheap open models behind an API (low $/M) push break-even far out; expensive frontier APIs or very high steady volume pull it in.`;
  };
  [".tok", ".api", ".gpu", ".tps", ".ming", ".eng"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- load test ---------- */
function initLoad() {
  const w = $("#w-load"); if (!w) return;
  const c = $("canvas", w);
  const sim = (n, cap, out, uni) => {
    const B = Math.min(n, cap), step = 0.012 + 0.00012 * B, thr = B / step;
    const pre = (uni ? 0.012 : 0.09) * (1 + B / cap), wait = n > cap ? (n - cap) / cap * out * step : 0;
    return { thr, ttft: 1.6 * (pre + wait) * 1000, tpot: step * 1000 };
  };
  const draw = () => {
    const cap = +$(".cap", w).value, slo = +$(".slo", w).value, out = +$(".out_t", w).value, uni = $(".uni", w).checked;
    $(".capv", w).textContent = cap; $(".slov", w).textContent = slo; $(".out_tv", w).textContent = out;
    const N = 512, x = cv(c), L = 55, R = 60, B = 30, Wd = c.width - L - R, Ht = c.height - B - 20;
    const data = []; for (let n = 1; n <= N; n++) data.push([n, sim(n, cap, out, uni)]);
    const tmax = Math.max(...data.map(d => d[1].thr)) * 1.1, lmax = Math.max(slo * 2.5, 500);
    const xs = n => L + (n - 1) / (N - 1) * Wd, yT = v => 15 + Ht * (1 - v / tmax), yL = v => 15 + Ht * (1 - Math.min(v, lmax) / lmax);
    x.strokeStyle = line(); x.strokeRect(L, 15, Wd, Ht); x.fillStyle = mut(); x.font = "12px sans-serif";
    x.fillText("concurrent users →", L + Wd / 2 - 50, c.height - 8); [1, 128, 256, 384, 512].forEach(n => x.fillText(n, xs(n) - 8, c.height - 18 + 12 - 12));
    x.fillStyle = "#2563eb"; x.fillText("tokens/s", 4, 12); x.fillStyle = "#dc2626"; x.fillText("p95 TTFT", c.width - R + 6, 12);
    x.setLineDash([5, 4]); x.strokeStyle = "#dc2626"; x.beginPath(); x.moveTo(L, yL(slo)); x.lineTo(L + Wd, yL(slo)); x.stroke(); x.setLineDash([]); x.fillStyle = "#dc2626"; x.fillText("SLO", L + Wd + 4, yL(slo) + 4);
    [["thr", "#2563eb", yT], ["ttft", "#dc2626", yL]].forEach(([k, col, f]) => { x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath(); data.forEach(([n, r], i) => i ? x.lineTo(xs(n), f(r[k])) : x.moveTo(xs(n), f(r[k]))); x.stroke(); }); x.lineWidth = 1;
    x.strokeStyle = mut(); x.setLineDash([2, 3]); x.beginPath(); x.moveTo(xs(cap), 15); x.lineTo(xs(cap), 15 + Ht); x.stroke(); x.setLineDash([]); x.fillStyle = mut(); x.fillText("KV full", xs(cap) + 3, 28);
    let ok = 0; data.forEach(([n, r]) => { if (r.ttft <= slo) ok = n; });
    const r = sim(Math.max(ok, 1), cap, out, uni), rc = sim(cap, cap, out, uni);
    $(".out", w).textContent = `Throughput rises until ${cap} concurrent sequences fill the KV cache (≈ ${Math.round(rc.thr).toLocaleString()} tokens/s), then stays flat while requests queue and TTFT climbs.\n` +
      (ok ? `Highest load meeting the ${slo} ms p95 TTFT SLO: ${ok} users, ${Math.round(r.thr).toLocaleString()} tokens/s. That is your goodput-based capacity.` : `Even one user misses the ${slo} ms SLO.`) +
      (uni ? "\n⚠ Same prompt every time: prefill is almost free because the prefix cache always hits. Real traffic won't look this good." : "");
  };
  [".cap", ".slo", ".out_t", ".uni"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- reward over-optimisation (Gao et al.) ---------- */
function initGoodhart() {
  const w = $("#w-goodhart"); if (!w) return;
  const c = $("canvas", w);
  const draw = () => {
    const d = +$(".d", w).value, rm = +$(".rm", w).value; $(".dv", w).textContent = d.toFixed(1);
    const a = 1, b = 0.45 / rm, gold = v => v <= 0 ? 0 : v * (a - b * Math.log(v)), proxy = v => 0.9 * v, dstar = Math.exp(a / b - 1);
    const x = cv(c), L = 45, B = 28, Wd = c.width - L - 150, Ht = c.height - B - 15, ymax = 9, ymin = -4;
    const xs = v => L + v / 10 * Wd, ys = v => 15 + Ht * (ymax - v) / (ymax - ymin);
    x.strokeStyle = line(); x.beginPath(); x.moveTo(L, ys(0)); x.lineTo(L + Wd, ys(0)); x.stroke(); x.fillStyle = mut(); x.font = "12px sans-serif"; x.fillText("√KL from the starting policy →", L + Wd / 2 - 80, c.height - 6); x.fillText("reward", 2, 14);
    [["proxy reward (what the optimiser sees)", "#2563eb", proxy], ["true / gold reward", "#059669", gold]].forEach(([n, col, f], k) => { x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath(); for (let i = 0; i <= 200; i++) { const v = i / 20, y = Math.max(ymin, Math.min(ymax, f(v))); i ? x.lineTo(xs(v), ys(y)) : x.moveTo(xs(v), ys(y)); } x.stroke(); x.fillStyle = col; x.fillText(n.split(" (")[0], L + Wd + 10, 30 + k * 18); });
    x.lineWidth = 1; if (dstar <= 10) { x.setLineDash([4, 4]); x.strokeStyle = "#059669"; x.beginPath(); x.moveTo(xs(dstar), 15); x.lineTo(xs(dstar), 15 + Ht); x.stroke(); x.setLineDash([]); }
    x.fillStyle = ink(); x.beginPath(); x.arc(xs(d), ys(Math.max(ymin, gold(d))), 5, 0, 7); x.fill(); x.beginPath(); x.arc(xs(d), ys(Math.min(ymax, proxy(d))), 5, 0, 7); x.fill();
    $(".out", w).textContent = `Gold reward R(d) = d(α − β·ln d), the RL form fitted by Gao et al.; the proxy keeps rising.\nAt d = ${d.toFixed(1)}: proxy ${proxy(d).toFixed(2)}, gold ${gold(d).toFixed(2)}. Gold peaks at d ≈ ${dstar.toFixed(1)}${dstar > 10 ? " (off the chart: a larger reward model is harder to exploit)" : ""}. ` +
      (d > dstar ? "You are past the peak: more optimisation now makes the model worse while the proxy says it's better." : "Still improving the true objective.");
  };
  [".d", ".rm"].forEach(s => $(s, w).oninput = draw); w._redraw = draw; draw();
}

/* ---------- fairness metrics ---------- */
function initFair() {
  const w = $("#w-fair"); if (!w) return;
  const mp = 0.65, mn = 0.38, sd = 0.14;
  const m = (br, t) => { const tpr = 1 - Phi((t - mp) / sd), fpr = 1 - Phi((t - mn) / sd), app = br * tpr + (1 - br) * fpr; return { tpr, fpr, app, ppv: app ? br * tpr / app : 0 }; };
  const upd = () => {
    const ba = +$(".ba", w).value, bb = +$(".bb", w).value, ta = +$(".ta", w).value, tb = +$(".tb", w).value;
    $(".bav", w).textContent = ba.toFixed(2); $(".bbv", w).textContent = bb.toFixed(2); $(".tav", w).textContent = ta.toFixed(2); $(".tbv", w).textContent = tb.toFixed(2);
    const A = m(ba, ta), Bm = m(bb, tb);
    const rows = [["approval rate (demographic parity)", "app"], ["true-positive rate (equal opportunity)", "tpr"], ["false-positive rate (equalized odds)", "fpr"], ["precision of approvals (predictive parity)", "ppv"]];
    $(".bars", w).innerHTML = rows.map(([n, k]) => { const gap = Math.abs(A[k] - Bm[k]); return `<div style="margin:6px 0"><div class="small">${n}: gap ${(100 * gap).toFixed(1)} pts ${gap < 0.02 ? "✓ equal" : ""}</div><div style="font-family:var(--mono);font-size:12px">A ${hbar(A[k], "#2563eb", 300)} ${(100 * A[k]).toFixed(0)}%</div><div style="font-family:var(--mono);font-size:12px">B ${hbar(Bm[k], "#d97706", 300)} ${(100 * Bm[k]).toFixed(0)}%</div></div>`; }).join("");
    $(".out", w).textContent = `The score means the same thing in both groups (same score distributions for qualified and unqualified people); only the share of qualified people differs.\n` +
      (Math.abs(ba - bb) > 0.01 ? "With different base rates, try the buttons: equalising TPR leaves approval rates and precision unequal, equalising approval rates breaks TPR. No threshold choice makes all four equal (unless the classifier is perfect)." : "With equal base rates, equal thresholds make every metric equal: the conflict only appears when base rates differ.");
  };
  $(".eqo", w).onclick = () => { $(".tb", w).value = $(".ta", w).value; upd(); };
  $(".dp", w).onclick = () => { const ba = +$(".ba", w).value, bb = +$(".bb", w).value, target = m(ba, +$(".ta", w).value).app; let lo = 0.05, hi = 0.95; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (m(bb, mid).app > target) lo = mid; else hi = mid; } $(".tb", w).value = ((lo + hi) / 2).toFixed(2); upd(); };
  [".ba", ".bb", ".ta", ".tb"].forEach(s => $(s, w).oninput = upd); upd();
}

window.addEventListener("DOMContentLoaded", () => {
  [initCkpt, initBreakeven, initLoad, initGoodhart, initFair].forEach(f => { try { f(); } catch (e) { console.error(f.name, e); } });
});
