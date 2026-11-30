(() => {
  "use strict";
  const C = window.CONFIG, CATS = window.CATEGORIES, DAYS = window.DAYS;
  const CARDS = window.CARDS.map((c, i) => ({ ...c, num: c.num || i + 1 }));
  const BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));
  const COLLECTIBLE = CARDS.filter(c => c.category !== "secret");
  const RAR = {
    commune:     { label: "Commune", rank: 0, color: "var(--r-commune)" },
    rare:        { label: "Rare", rank: 1, color: "var(--r-rare)" },
    epique:      { label: "Épique", rank: 2, color: "var(--r-epique)" },
    legendaire:  { label: "Légendaire", rank: 3, color: "var(--r-legendaire)" },
    chromatique: { label: "Légendaire chromatique", rank: 4, color: "var(--r-chromatique)" },
    mythique:    { label: "Mythique", rank: 5, color: "var(--r-mythique)" }
  };
  const MONTH_DAY = d => (d === 1 ? "1er" : d) + " décembre";
  const params = new URLSearchParams(location.search);
  const TEST = C.allowTest !== false && params.has("test");
  // Totaux de la collection complète (fixés par le script de publication,
  // pour que la collection ne soit pas "complète" avant le 24)
  const TOTAL = () => C.totalCards || COLLECTIBLE.length;
  const CAT_TOTAL = cat => (C.catTotals && C.catTotals[cat]) || COLLECTIBLE.filter(c => c.category === cat).length;

  /* ---------------- utilitaires ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const el = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const bid = (d, i) => "d" + d + "-b" + i;

  /* ---------------- sauvegarde ---------------- */
  const KEY = "avent-" + C.year + (TEST ? "-test" : "");
  const fresh = () => ({ auth: false, opened: {}, owned: {}, quiz: {}, quizFirst: {}, quizMiss: {}, onTime: {}, ach: {} });
  let state;
  try { state = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { state = fresh(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } };

  /* ---------------- dates ---------------- */
  const now = () => new Date();
  const dayUnlocked = d => TEST || now() >= new Date(C.year, 11, d);
  const isToday = d => { const n = now(); return n.getFullYear() === C.year && n.getMonth() === 11 && n.getDate() === d; };
  const dayDone = d => !!DAYS[d] && DAYS[d].boosters.every((b, i) => state.opened[bid(d, i)]);
  function untilText(d) {
    const ms = new Date(C.year, 11, d) - now();
    const h = Math.ceil(ms / 3600000);
    if (h <= 24) return "dans " + h + " h";
    return "J-" + Math.ceil(ms / 86400000);
  }

  /* ---------------- collection ---------------- */
  const uniqueOwned = () => COLLECTIBLE.filter(c => state.owned[c.id]).length;
  const ownedMinRank = r => CARDS.some(c => state.owned[c.id] && RAR[c.rarity].rank >= r);
  const catOwned = cat => COLLECTIBLE.filter(c => c.category === cat && state.owned[c.id]).length;
  const catComplete = cat => CAT_TOTAL(cat) > 0 && catOwned(cat) >= CAT_TOTAL(cat);
  const catProg = cat => [catOwned(cat), CAT_TOTAL(cat)];

  /* ---------------- succès ---------------- */
  const ACH = [
    { id: "first", icon: "🎁", title: "Premier booster", desc: "Ouvrir ton tout premier booster", check: () => Object.keys(state.opened).length >= 1 },
    { id: "ten", icon: "🃏", title: "Petite collectionneuse", desc: "Obtenir 10 cartes différentes", check: () => uniqueOwned() >= 10, prog: () => [Math.min(uniqueOwned(), 10), 10] },
    { id: "leg", icon: "🌟", title: "Coup de chance", desc: "Obtenir une carte Légendaire", check: () => ownedMinRank(3) },
    { id: "chroma", icon: "🌈", title: "Brillance absolue", desc: "Obtenir une Légendaire chromatique", check: () => CARDS.some(c => state.owned[c.id] && c.rarity === "chromatique"), hidden: true },
    { id: "travel", icon: "✈️", title: "Collectionneuse de voyages", desc: "Obtenir toutes les cartes Voyages", check: () => catComplete("voyage"), prog: () => catProg("voyage") },
    { id: "vic", icon: "🐶", title: "Team Vic", desc: "Obtenir toutes les cartes de Vic", check: () => catComplete("vic"), prog: () => catProg("vic") },
    { id: "films", icon: "🎬", title: "Soirée plaid", desc: "Obtenir toutes les cartes Films & séries", check: () => catComplete("films"), prog: () => catProg("films") },
    { id: "quiz", icon: "🧠", title: "Je te connais par cœur", desc: "Réussir 5 quiz du premier coup", check: () => Object.keys(state.quizFirst).length >= 5, prog: () => [Math.min(Object.keys(state.quizFirst).length, 5), 5] },
    { id: "ontime", icon: "⏰", title: "Fidèle au poste", desc: "Ouvrir ta case le jour même 7 fois", check: () => Object.keys(state.onTime).length >= 7, prog: () => [Math.min(Object.keys(state.onTime).length, 7), 7] },
    { id: "all", icon: "👑", title: "Collection complète", desc: "Obtenir toutes les cartes… une surprise t'attend", check: () => uniqueOwned() >= TOTAL(), prog: () => [uniqueOwned(), TOTAL()], reward: "secret" }
  ];

  function checkAchievements() {
    const unlocked = [];
    for (const a of ACH) {
      if (!state.ach[a.id] && a.check()) {
        state.ach[a.id] = Date.now();
        unlocked.push(a);
        if (a.reward && BY_ID[a.reward]) state.owned[a.reward] = (state.owned[a.reward] || 0) + 1;
      }
    }
    if (unlocked.length) save();
    unlocked.forEach((a, i) => setTimeout(() => {
      toast(a.icon, "Succès débloqué", a.title);
      if (a.reward) setTimeout(() => showCard(a.reward, true), 1200);
    }, i * 900));
  }

  function toast(icon, small, text) {
    const t = el(`<div class="toast"><span class="ic">${icon}</span><div><small>${esc(small)}</small><b>${esc(text)}</b></div></div>`);
    $("#toasts").appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 450); }, 3400);
  }

  /* ---------------- rendu d'une carte ---------------- */
  function cardHTML(c, { mini = false } = {}) {
    const cat = CATS[c.category] || { label: c.category, icon: "" };
    const art = c.img
      ? `<img src="${esc(c.img)}" alt="" loading="lazy" draggable="false">`
      : `<div class="c-emoji">${esc(c.emoji || "🎁")}</div>`;
    const stats = (c.stats || []).slice(0, 3).map(([k, v]) =>
      `<div class="c-stat"><span>${esc(k)}</span><span class="bar"><i style="width:${clamp(+v, 0, 100)}%"></i></span><b>${esc(v)}</b></div>`).join("");
    const type = [cat.icon + " " + cat.label, c.place].filter(Boolean).map(esc).join(" · ");
    return `<div class="card r-${c.rarity}${mini ? " mini" : ""}" data-id="${esc(c.id)}">
      <div class="card-frame">
        <div class="c-top"><span class="c-title">${esc(c.title)}</span><span class="c-gem"></span></div>
        <div class="c-art">${art}</div>
        <div class="c-type">${type}</div>
        <div class="c-stats">${stats}</div>
        <div class="c-foot"><span>${esc(c.date || "")}</span><span>#${String(c.num).padStart(3, "0")}</span></div>
      </div>
      <div class="shine"></div><div class="glare"></div>
    </div>`;
  }
  const unknownHTML = c => `<div class="card unknown"><div class="card-frame"><span class="q">?</span></div><div class="unum">#${String(c.num).padStart(3, "0")}</div></div>`;

  const packHTML = (title, sub) => `<div class="pack-wrap"><div class="pack">
      <div class="pack-top"></div><div class="ribbon-v"></div><div class="ribbon-h"></div><div class="bow">🎀</div>
      <div class="pack-title">${esc(title)}</div><div class="pack-sub">${esc(sub)}</div></div></div>`;

  /* ---------------- holo : inclinaison ---------------- */
  let tilt = { x: 0, y: 0 }, tiltRaf = 0, gyro = false;
  function applyTilt() {
    tiltRaf = 0;
    $$(".tiltable .card").forEach(c => {
      c.style.setProperty("--ry", (tilt.x * 14).toFixed(2) + "deg");
      c.style.setProperty("--rx", (-tilt.y * 14).toFixed(2) + "deg");
      c.style.setProperty("--mx", (50 + tilt.x * 45).toFixed(1) + "%");
      c.style.setProperty("--my", (50 + tilt.y * 45).toFixed(1) + "%");
    });
  }
  const queueTilt = () => { if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTilt); };
  window.addEventListener("deviceorientation", e => {
    if (e.beta == null) return;
    gyro = true;
    tilt = { x: clamp((e.gamma || 0) / 25, -1, 1), y: clamp(((e.beta || 0) - 40) / 25, -1, 1) };
    queueTilt();
  });
  document.addEventListener("pointermove", e => {
    if (gyro && e.pointerType !== "mouse") return;
    const card = e.target.closest && e.target.closest(".tiltable .card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    tilt = { x: clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), y: clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1) };
    queueTilt();
  });
  let askedGyro = false;
  function askGyro() {
    if (askedGyro) return; askedGyro = true;
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        DeviceOrientationEvent.requestPermission().catch(() => { });
      }
    } catch (e) { }
  }
  document.addEventListener("click", askGyro, { once: true, capture: true });

  /* ---------------- neige ---------------- */
  (function snow() {
    const box = $("#snow"); const n = window.innerWidth < 600 ? 28 : 50;
    for (let i = 0; i < n; i++) {
      const f = document.createElement("span");
      f.className = "flake"; f.textContent = Math.random() < .3 ? "❄" : "•";
      f.style.left = Math.random() * 100 + "%";
      f.style.fontSize = (6 + Math.random() * 10) + "px";
      f.style.opacity = (.25 + Math.random() * .55).toFixed(2);
      f.style.setProperty("--drift", (Math.random() * 80 - 40) + "px");
      f.style.animationDuration = (9 + Math.random() * 14) + "s";
      f.style.animationDelay = (-Math.random() * 20) + "s";
      box.appendChild(f);
    }
  })();

  /* ---------------- navigation ---------------- */
  let currentView = "calendar";
  function setView(v) {
    currentView = v;
    $$(".tabbar button").forEach(b => b.classList.toggle("active", b.dataset.view === v));
    $$(".view").forEach(s => s.classList.toggle("active", s.id === "view-" + v));
    render();
    window.scrollTo({ top: 0 });
  }
  $$(".tabbar button").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));

  function render() {
    $("#progress-pill").textContent = "🃏 " + uniqueOwned() + " / " + TOTAL();
    if (currentView === "calendar") renderCalendar();
    if (currentView === "collection") renderCollection();
    if (currentView === "ach") renderAch();
  }

  /* ---------------- calendrier ---------------- */
  function renderCalendar() {
    const g = $("#cal-grid"); g.innerHTML = "";
    for (let d = 1; d <= 24; d++) {
      const day = DAYS[d] || { boosters: [] };
      const un = dayUnlocked(d) && !!DAYS[d], done = un && dayDone(d);
      const left = day.boosters.filter((b, i) => !state.opened[bid(d, i)]).length;
      const status = !un ? "locked" : done ? "done" : "open";
      const meta = !un ? (dayUnlocked(d) ? "🔒 bientôt" : "🔒 " + untilText(d)) : done ? "✓ ouvert" : (day.quiz && !state.quiz[d] ? "❓ quiz" : "🎁 × " + left);
      const t = el(`<button class="tile ${status}${d === 24 ? " big" : ""}"><span class="num">${d}</span><span class="meta">${meta}</span></button>`);
      t.addEventListener("click", () => {
        if (!un) {
          t.animate([{ transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 250 });
          toast("⏳", "Patience…", dayUnlocked(d) ? "Le Père Noël emballe encore cette case… reviens un peu plus tard 🎅" : "Cette case s'ouvre le " + MONTH_DAY(d));
          return;
        }
        openDay(d);
      });
      g.appendChild(t);
    }
  }

  /* ---------------- fenêtre ---------------- */
  function openSheet(html) {
    $("#sheet-body").innerHTML = html;
    $("#sheet").hidden = false;
    $(".sheet-panel").scrollTop = 0;
    document.body.style.overflow = "hidden";
  }
  function closeSheet() { $("#sheet").hidden = true; document.body.style.overflow = ""; render(); }
  $$("#sheet [data-close]").forEach(b => b.addEventListener("click", closeSheet));

  const WRONG = ["Raté ! Réessaie 😏", "Hmm… vraiment ? 🤨", "Pas du tout ! 😂", "Tu me déçois un peu là 😜", "Indice : réfléchis avec ton cœur 💭"];

  function openDay(d) {
    const day = DAYS[d];
    let html = `<h2 class="day-title">${MONTH_DAY(d)}</h2>`;
    if (day.quiz && !state.quiz[d]) {
      html += `<p class="day-sub">Réponds à la question pour débloquer tes boosters.</p>
        <div class="quiz"><div class="quiz-label">❓ Quiz du jour</div><div class="quiz-q">${esc(day.quiz.question)}</div>
        <div class="quiz-opts">${day.quiz.options.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join("")}</div>
        <p class="quiz-msg"></p></div>`;
      openSheet(html);
      $$(".quiz-opts button").forEach(b => b.addEventListener("click", () => {
        const i = +b.dataset.i;
        if (i === day.quiz.answer) {
          b.classList.add("right");
          state.quiz[d] = true;
          if (!state.quizMiss[d]) state.quizFirst[d] = true;
          save();
          $(".quiz-msg").style.color = "#7fd0a0";
          $(".quiz-msg").textContent = state.quizMiss[d] ? "Enfin ! 🎉" : "Bravo, du premier coup ! 🎉";
          setTimeout(() => { checkAchievements(); openDay(d); }, 900);
        } else {
          state.quizMiss[d] = true; save();
          b.classList.remove("wrong"); void b.offsetWidth; b.classList.add("wrong");
          $(".quiz-msg").textContent = WRONG[Math.floor(Math.random() * WRONG.length)];
        }
      }));
      return;
    }
    const total = day.boosters.length;
    html += `<p class="day-sub">${total > 1 ? total + " boosters t'attendent aujourd'hui" : "Un booster t'attend aujourd'hui"} 🎄</p>
      <div class="boosters">${day.boosters.map((b, i) => `<button class="booster-btn${state.opened[bid(d, i)] ? " opened" : ""}" data-i="${i}">${packHTML("Jour " + d, b.cards.length + " cartes")}<span class="lbl">${esc(b.name)}</span></button>`).join("")}</div>`;
    const got = day.boosters.flatMap((b, i) => state.opened[bid(d, i)] ? b.cards : []);
    if (got.length) html += `<div class="section-label">Cartes de ce jour</div><div class="day-cards">${got.map(id => `<div class="coll-item" data-card="${esc(id)}">${cardHTML(BY_ID[id], { mini: true })}</div>`).join("")}</div>`;
    if (day.letter && dayDone(d)) html += `<button class="btn btn-gold letter-btn" id="letter-btn">💌 Lire la lettre</button>`;
    openSheet(html);
    $$(".booster-btn").forEach(b => b.addEventListener("click", () => {
      const i = +b.dataset.i;
      if (state.opened[bid(d, i)]) { toast("✓", "Déjà ouvert", "Retrouve ces cartes dans ta collection"); return; }
      openBooster(d, i);
    }));
    $$("[data-card]", $("#sheet-body")).forEach(x => x.addEventListener("click", () => showCard(x.dataset.card)));
    const lb = $("#letter-btn"); if (lb) lb.addEventListener("click", () => openLetter(d));
  }

  function openLetter(d) {
    openSheet(`<h2 class="day-title">💌 Pour toi</h2><div class="letter">${esc(DAYS[d].letter)}</div>
      <p style="text-align:center;margin-top:18px"><button class="btn btn-ghost" id="back-day">← Retour</button></p>`);
    $("#back-day").addEventListener("click", () => openDay(d));
  }

  function showCard(id, isReward) {
    const c = BY_ID[id]; if (!c) return;
    const r = RAR[c.rarity];
    openSheet(`${isReward ? `<h2 class="day-title" style="text-align:center">🗝️ Récompense secrète</h2>` : ""}
      <div class="detail-card tiltable">${cardHTML(c)}</div>
      <p class="tilt-tip">${gyro ? "Incline ton téléphone ✨" : "Bouge la carte du doigt ✨"}</p>
      <div class="detail-info">
        <span class="detail-rarity" style="color:${r.color}">${r.label}</span>
        <h2 class="day-title" style="font-size:24px">${esc(c.title)}</h2>
        ${c.anecdote ? `<p class="detail-anec">${esc(c.anecdote)}</p>` : ""}
        <p class="detail-meta">${[c.date, c.place].filter(Boolean).map(esc).join(" · ")}${state.owned[id] > 1 ? " · possédée ×" + state.owned[id] : ""}</p>
      </div>`);
    tilt = { x: 0, y: 0 }; applyTilt();
  }

  /* ---------------- ouverture d'un booster ---------------- */
  async function openBooster(d, i) {
    const b = DAYS[d].boosters[i];
    const cards = b.cards.map(id => BY_ID[id]).filter(Boolean).sort((a, z) => RAR[a.rarity].rank - RAR[z.rarity].rank);
    const best = Math.max(...cards.map(c => RAR[c.rarity].rank));
    const isNew = {};
    cards.forEach(c => { isNew[c.id] = !state.owned[c.id]; });

    $("#sheet").hidden = true;
    const ov = $("#opening");
    ov.innerHTML = `<button class="op-close" aria-label="Fermer">✕</button>
      <div class="op-stage"><div class="op-pack">${packHTML("Jour " + d, b.name)}</div></div>
      <p class="op-hint">Touche le booster pour l'ouvrir</p>`;
    ov.hidden = false;
    document.body.style.overflow = "hidden";
    $(".op-close", ov).addEventListener("click", () => closeOpening(d));

    const pack = $(".op-pack", ov);
    await new Promise(res => pack.addEventListener("click", res, { once: true }));

    // on enregistre tout de suite (si elle ferme en plein milieu, rien n'est perdu)
    state.opened[bid(d, i)] = Date.now();
    if (isToday(d)) state.onTime[d] = true;
    cards.forEach(c => { state.owned[c.id] = (state.owned[c.id] || 0) + 1; });
    save();

    $(".op-hint", ov).textContent = best >= 3 ? "Quelque chose de spécial se prépare…" : "";
    pack.classList.add("shaking");
    if (navigator.vibrate) navigator.vibrate(best >= 3 ? [60, 40, 60, 40, 120] : 40);
    await wait(best >= 3 ? 700 : 500);
    if (best >= 3) { pack.classList.add("hard"); await wait(900); }
    pack.classList.remove("shaking", "hard");
    pack.classList.add("torn");
    await wait(550);
    pack.classList.add("gone");
    await wait(450);

    const stage = $(".op-stage", ov);
    $(".op-hint", ov).textContent = "";
    const counter = el(`<div class="op-counter"></div>`); ov.appendChild(counter);

    for (let k = 0; k < cards.length; k++) {
      const c = cards[k], rank = RAR[c.rarity].rank;
      counter.textContent = (k + 1) + " / " + cards.length;
      stage.innerHTML = `<div class="flip flip-enter"><div class="flip-inner">
          <div class="flip-face back"><div class="card-back${rank >= 3 ? " hint-high" : ""}">🎄</div></div>
          <div class="flip-face front tiltable">${cardHTML(c)}</div></div></div>`;
      $(".op-hint", ov).textContent = "Touche pour retourner";
      const flip = $(".flip", stage);
      await new Promise(res => flip.addEventListener("click", res, { once: true }));
      $(".op-hint", ov).textContent = "";
      flip.classList.add("half");
      await wait(200);
      flip.classList.add("flipped");
      flip.classList.remove("half");
      tilt = { x: 0, y: 0 }; applyTilt();
      if (rank >= 3) celebrate(ov, c.rarity);
      else if (rank === 2 && navigator.vibrate) navigator.vibrate(30);
      await wait(450);
      const r = RAR[c.rarity];
      flip.appendChild(el(`<div class="rarity-banner" style="color:${r.color}">${r.label}</div>`));
      flip.appendChild(el(`<span class="new-badge${isNew[c.id] ? "" : " dup"}">${isNew[c.id] ? "NOUVEAU" : "Doublon"}</span>`));
      $(".op-hint", ov).textContent = k < cards.length - 1 ? "Touche pour la suivante" : "Touche pour voir le résumé";
      await wait(300);
      await new Promise(res => flip.addEventListener("click", res, { once: true }));
      $$(".rays", ov).forEach(x => x.remove());
      flip.classList.add("flip-leave");
      await wait(280);
    }
    counter.remove();

    // résumé
    stage.remove(); $(".op-hint", ov).remove();
    const sum = el(`<div class="summary"><h2>Ton butin 🎁</h2><div class="summary-grid">${cards.map((c, n) =>
      `<div style="animation-delay:${n * 80}ms" data-card="${esc(c.id)}">${cardHTML(c, { mini: true })}${isNew[c.id] ? '<span class="new-badge">NEW</span>' : ""}</div>`).join("")}</div>
      <button class="btn btn-gold">Ajouter à ma collection</button></div>`);
    ov.appendChild(sum);
    $(".btn", sum).addEventListener("click", () => closeOpening(d));
  }

  function closeOpening(d) {
    const ov = $("#opening");
    ov.hidden = true; ov.innerHTML = "";
    document.body.style.overflow = "";
    render();
    checkAchievements();
    if (d) openDay(d);
  }

  function celebrate(ov, rarity) {
    const colors = {
      legendaire: ["#f0b740", "#fff3c4", "#ffdd77"],
      chromatique: ["#ff7ad9", "#ffd36a", "#7dffb0", "#6ac8ff", "#c48bff"],
      mythique: ["#ff3b5c", "#ffd1dc", "#fff", "#ff8fa3"]
    }[rarity] || ["#fff"];
    const rays = el(`<div class="rays"></div>`);
    if (rarity === "chromatique") rays.style.setProperty("--ray", "rgba(255,122,217,.25)");
    if (rarity === "mythique") rays.style.setProperty("--ray", "rgba(255,59,92,.25)");
    ov.insertBefore(rays, ov.firstChild);
    const flash = el(`<div class="flash"></div>`); ov.appendChild(flash); setTimeout(() => flash.remove(), 800);
    const n = rarity === "legendaire" ? 40 : 70;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span"); p.className = "particle";
      const a = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 260;
      p.style.setProperty("--dx", Math.cos(a) * dist + "px");
      p.style.setProperty("--dy", Math.sin(a) * dist + "px");
      p.style.background = colors[i % colors.length];
      if (rarity === "mythique" && i % 3 === 0) { p.textContent = "❤"; p.style.background = "none"; p.style.color = colors[0]; p.style.fontSize = "16px"; }
      p.style.animationDelay = Math.random() * 150 + "ms";
      ov.appendChild(p); setTimeout(() => p.remove(), 1600);
    }
    if (navigator.vibrate) navigator.vibrate([80, 50, 160]);
  }

  /* ---------------- collection ---------------- */
  let filter = "all";
  function renderCollection() {
    const owned = uniqueOwned(), total = TOTAL();
    $("#coll-count").innerHTML = `${owned} / ${total} cartes<div class="coll-bar"><i style="width:${(owned / total * 100).toFixed(1)}%"></i></div>`;
    $("#rar-summary").innerHTML = Object.entries(RAR).map(([k, r]) => {
      const n = CARDS.filter(c => c.rarity === k && state.owned[c.id]).length;
      return n ? `<span class="rar-chip" style="color:${r.color}">${r.label} × ${n}</span>` : "";
    }).join("");

    const cats = Object.keys(CATS).filter(k => CARDS.some(c => c.category === k) && (k !== "secret" || state.owned.secret));
    const chips = $("#chips"); chips.innerHTML = "";
    [["all", "Tout"], ["owned", "Mes cartes"], ...cats.map(k => [k, CATS[k].icon + " " + CATS[k].label])].forEach(([k, label]) => {
      const b = el(`<button class="chip${filter === k ? " active" : ""}">${esc(label)}</button>`);
      b.addEventListener("click", () => { filter = k; renderCollection(); });
      chips.appendChild(b);
    });

    let list = CARDS.filter(c => c.category !== "secret" || state.owned[c.id]);
    if (filter === "owned") list = list.filter(c => state.owned[c.id]);
    else if (filter !== "all") list = list.filter(c => c.category === filter);
    const g = $("#coll-grid"); g.innerHTML = "";
    if (!list.length) { g.innerHTML = `<p class="empty" style="grid-column:1/-1">Aucune carte ici pour l'instant… ouvre un booster ! 🎁</p>`; return; }
    list.forEach(c => {
      const has = state.owned[c.id];
      const item = el(`<div class="coll-item">${has ? cardHTML(c, { mini: true }) : unknownHTML(c)}${has > 1 ? `<span class="count">×${has}</span>` : ""}</div>`);
      if (has) item.addEventListener("click", () => showCard(c.id));
      g.appendChild(item);
    });
    // emplacements des cartes pas encore publiées
    if (filter === "all") {
      const present = new Set(COLLECTIBLE.map(c => c.num));
      for (let k = 1; k <= TOTAL(); k++) {
        if (!present.has(k)) g.appendChild(el(`<div class="coll-item">${unknownHTML({ num: k })}</div>`));
      }
    }
  }

  /* ---------------- succès ---------------- */
  function renderAch() {
    const box = $("#ach-list"); box.innerHTML = "";
    ACH.forEach(a => {
      const done = !!state.ach[a.id];
      const secret = a.hidden && !done;
      const p = a.prog && !done ? a.prog() : null;
      box.appendChild(el(`<div class="ach${done ? " done" : ""}"><div class="ic">${secret ? "❔" : a.icon}</div><div>
        <h3>${secret ? "Succès secret" : esc(a.title)}</h3><p>${secret ? "Continue à ouvrir des boosters…" : esc(a.desc)}</p>
        ${p ? `<div class="prog">${p[0]} / ${p[1]}</div>` : ""}</div></div>`));
    });
  }

  /* ---------------- accès ---------------- */
  function start() {
    $("#gate").hidden = true;
    $("#app").hidden = false;
    $(".brand").innerHTML = esc(C.title).replace(esc(C.herName), `<em>${esc(C.herName)}</em>`);
    $(".sub").textContent = C.subtitle;
    render();
    if (TEST) {
      const bar = el(`<div class="test-bar"><button id="t-reset">↺ reset (test)</button></div>`);
      document.body.appendChild(bar);
      $("#t-reset").addEventListener("click", () => { state = fresh(); state.auth = true; save(); render(); });
    }
    // rafraîchir les cases à minuit
    setInterval(() => { if (currentView === "calendar" && $("#sheet").hidden && $("#opening").hidden) renderCalendar(); }, 60000);
  }

  if (state.auth || !C.gate) start();
  else {
    $("#gate").hidden = false;
    $(".gate-title").textContent = C.title;
    $(".gate-q").textContent = C.gate.question;
    $("#gate-form").addEventListener("submit", e => {
      e.preventDefault();
      askGyro();
      const simplify = s => norm(s).replace(/^le /, "").replace(/ /g, "");
      const v = simplify($("#gate-input").value);
      if (v && C.gate.answers.some(a => simplify(a) === v)) { state.auth = true; save(); start(); }
      else { $(".gate-err").hidden = false; $(".gate-box").animate([{ transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: 300 }); }
    });
  }
})();
