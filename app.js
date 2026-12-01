(() => {
  "use strict";
  const C = window.CONFIG, CATS = window.CATEGORIES, DAYS = window.DAYS;
  const { RAR, esc, cardHTML: renderCard } = window.CardRender;
  const CARDS = window.CARDS.map((c, i) => ({ ...c, num: c.num || i + 1 }));
  const BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));
  const COLLECTIBLE = CARDS.filter(c => c.category !== "secret");
  const MONTH_DAY = d => (d === 1 ? "1er" : d) + " décembre";
  const params = new URLSearchParams(location.search);
  const TEST = C.allowTest !== false && params.has("test");
  // Totaux de la collection complète (fixés par le script de publication)
  const TOTAL = () => C.totalCards || COLLECTIBLE.length;
  const CAT_TOTAL = cat => (C.catTotals && C.catTotals[cat]) || COLLECTIBLE.filter(c => c.category === cat).length;

  /* ---------------- utilitaires ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const bid = (d, i) => "d" + d + "-b" + i;
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };
  const cardHTML = (c, o = {}) => renderCard(c, { total: TOTAL(), ...o });

  /* ---------------- sauvegarde (un profil = une progression) ---------------- */
  const BASE_KEY = "avent-" + C.year;
  const SESSION_KEY = "avent-session";
  if (params.has("reset")) {
    if (confirm("Réinitialiser toute la progression sur cet appareil ?")) {
      try { ["", "-test", "-hugo"].forEach(s => localStorage.removeItem(BASE_KEY + s)); sessionStorage.removeItem(SESSION_KEY); } catch (e) { }
    }
    location.replace(location.pathname + (TEST ? "?test" : ""));
    return;
  }
  const fresh = () => ({ opened: {}, owned: {}, quiz: {}, quizFirst: {}, quizMiss: {}, onTime: {}, ach: {}, achSeen: {}, used: {}, claims: {}, mirror: {}, heartDays: {}, heartSlots: {}, eggs: {} });
  let PROFILE = "pauline", KEY = BASE_KEY, state = fresh();
  function setProfile(p) {
    PROFILE = p;
    KEY = BASE_KEY + (TEST ? "-test" : p === "hugo" ? "-hugo" : "");
    try { state = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { state = fresh(); }
  }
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
    { id: "eggs", icon: "🥚", title: "Chasseuse d'easter eggs", desc: "Trouver 5 secrets cachés dans l'appli", check: () => eggCount() >= 5, prog: () => [Math.min(eggCount(), 5), 5], hidden: true, hint: "Des secrets se cachent dans l'appli… 🥚" },
    { id: "all", icon: "👑", title: "Collection complète", desc: "Obtenir toutes les cartes… une surprise t'attend", check: () => uniqueOwned() >= TOTAL(), prog: () => [uniqueOwned(), TOTAL()], card: "secret" }
  ];
  const eggCount = () => Object.keys(state.eggs || {}).length;
  const REWARDS = C.rewards || {};
  const rewardOf = a => REWARDS[a.id] && REWARDS[a.id].title ? REWARDS[a.id] : null;

  // Les succès débloqués restent "emballés" : une pastille rouge sur l'onglet Succès,
  // et on les ouvre comme des cadeaux.
  const unseenAch = () => ACH.filter(a => state.ach[a.id] && !state.achSeen[a.id]);
  function updateBadge() {
    const n = unseenAch().length;
    const tab = $('.tabbar [data-view="ach"]'); if (!tab) return;
    let b = $(".badge", tab);
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = el(`<span class="badge"></span>`); tab.appendChild(b); }
    if (b.textContent !== String(n)) { b.textContent = n; b.animate([{ transform: "scale(.4)" }, { transform: "scale(1.3)" }, { transform: "scale(1)" }], { duration: 450, easing: "cubic-bezier(.2,.9,.3,1.4)" }); }
  }
  function checkAchievements() {
    let n = 0;
    for (const a of ACH) {
      if (!state.ach[a.id] && a.check()) { state.ach[a.id] = Date.now(); n++; }
    }
    if (n) { save(); buzz(30); }
    updateBadge();
  }

  function openGift(a) {
    const ov = $("#opening");
    ov.innerHTML = `<button class="op-close" aria-label="Fermer">✕</button>
      <div class="gift-stage"><div class="gift">🎁</div></div>
      <p class="op-hint">Touche le cadeau pour l'ouvrir</p>`;
    ov.hidden = false;
    document.body.style.overflow = "hidden";
    $(".op-close", ov).addEventListener("click", () => { ov.hidden = true; ov.innerHTML = ""; document.body.style.overflow = ""; });
    const g = $(".gift", ov);
    let busy = false;
    g.addEventListener("click", async () => {
      if (busy) return; busy = true;
      $(".op-hint", ov).textContent = "";
      g.classList.add("shaking"); buzz([30, 40, 30, 40, 30]);
      await wait(800);
      g.classList.remove("shaking"); g.classList.add("pop");
      celebrate(ov, a.id === "all" ? "mythique" : a.id === "chroma" ? "chromatique" : "legendaire");
      await wait(550);
      ov.hidden = true; ov.innerHTML = ""; document.body.style.overflow = "";
      revealAch(a);
    });
  }

  function revealAch(a) {
    state.achSeen[a.id] = Date.now();
    if (a.card && BY_ID[a.card] && !state.owned[a.card]) state.owned[a.card] = 1;
    save(); updateBadge();
    if (currentView === "ach") renderAch();
    const after = a.card && BY_ID[a.card] ? () => showCard(a.card, true) : null;
    const head = `<div class="ach-reveal"><div class="ar-ic">${a.icon}</div><div class="ar-k">Succès débloqué</div>
      <h2 class="day-title">${esc(a.title)}</h2><p class="day-sub">${esc(a.desc)}</p></div>`;
    if (rewardOf(a)) return showVouchers([a], true, after, head);
    openSheet(head + `<div class="v-actions"><button class="btn btn-gold" id="v-ok">${after ? "Et ce n'est pas tout… →" : "Super !"}</button></div>`);
    $("#v-ok").addEventListener("click", () => { if (after) after(); else closeSheet(); });
  }

  /* ---------------- bons cadeaux ---------------- */
  const HIS = () => C.hisName || "ton chéri";
  const isDesktop = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const claimOf = id => state.claims && state.claims[id];
  function whenText(c) {
    if (!c || !c.date) return "";
    const d = new Date(c.date + "T12:00");
    const s = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    return s + (c.time ? " à " + c.time.replace(":", "h") : "");
  }
  function voucherHTML(a) {
    const r = rewardOf(a); if (!r) return "";
    const used = state.used && state.used[a.id];
    const c = claimOf(a.id);
    let act = "";
    if (used) act = `<button class="v-link" data-v="unuse" data-id="${a.id}">↺ Pas encore utilisé</button>`;
    else if (!c) act = `<button class="btn btn-primary v-claim" data-v="claim" data-id="${a.id}">🎁 Récupérer</button>`;
    else if (!c.date) act = `<div class="v-when">✓ Récupéré</div><button class="btn btn-gold" data-v="date" data-id="${a.id}">📅 Choisir la date</button>`;
    else act = `<div class="v-when">📅 Prévu ${esc(whenText(c))}</div>
      <div class="v-row"><button class="btn btn-ghost small" data-v="date" data-id="${a.id}">Changer</button><button class="btn btn-ghost small" data-v="share" data-id="${a.id}">💌 Prévenir ${esc(HIS())}</button><button class="btn btn-ghost small" data-v="use" data-id="${a.id}">✓ Utilisé</button></div>`;
    return `<div class="voucher${used ? " used" : ""}" data-ach="${a.id}">
      <div class="v-top">BON POUR</div>
      <div class="v-icon">${esc(r.icon || "🎁")}</div>
      <div class="v-title">${esc(r.title)}</div>
      ${r.text ? `<div class="v-text">${esc(r.text)}</div>` : ""}
      <div class="v-act">${act}</div>
      <div class="v-foot"><span>Succès : ${esc(a.title)}</span><span>Valable pour toujours · ${esc(C.hisName || "")} 💌</span></div>
      ${used ? `<div class="v-stamp">UTILISÉ</div>` : ""}
    </div>`;
  }
  function showVouchers(list, isNew, after, head) {
    const again = () => showVouchers(list, false, after, head);
    openSheet(`${head ? head + `<div class="ar-sep">🎟️ Ta récompense</div>` : `<h2 class="day-title">🎟️ ${isNew ? (list.length > 1 ? "Tu as gagné des bons !" : "Tu as gagné un bon !") : "Ton bon"}</h2>
      <p class="day-sub">${isNew ? "Récupère-le maintenant ou plus tard : tous tes bons sont dans l'onglet Succès 😉" : "Récupère ton bon et choisis quand l'utiliser."}</p>`}
      <div class="vouchers">${list.map(voucherHTML).join("")}</div>
      <div class="v-actions"><button class="btn btn-gold" id="v-ok">${after ? "Et ce n'est pas tout… →" : isNew ? "Super !" : "Fermer"}</button></div>`);
    $("#v-ok").addEventListener("click", () => { if (after) after(); else closeSheet(); });
    $$("[data-v]", $("#sheet-body")).forEach(btn => {
      const a = ACH.find(x => x.id === btn.dataset.id); if (!a) return;
      const r = rewardOf(a);
      const act = btn.dataset.v;
      if (act === "claim" && r.prank && isDesktop()) runaway(btn);
      btn.addEventListener("click", () => {
        if (act === "claim") {
          const go = () => { state.claims[a.id] = { at: Date.now() }; save(); buzz([30, 30, 80]); pickDate(a, again); };
          if (r.prank && !isDesktop()) prankTaps(btn, go); else go();
        }
        if (act === "date") pickDate(a, again);
        if (act === "share") shareClaim(a);
        if (act === "use") { state.used[a.id] = Date.now(); save(); again(); }
        if (act === "unuse") { delete state.used[a.id]; save(); again(); }
      });
    });
  }

  // 😈 sur ordi : le bouton s'enfuit deux fois quand la souris approche
  function runaway(btn) {
    let dodges = 0, last = 0, pos = { x: 0, y: 0 };
    const onMove = e => {
      if (!btn.isConnected) { document.removeEventListener("mousemove", onMove); return; }
      if (dodges >= 2) return;
      const b = btn.getBoundingClientRect();
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      if (Math.hypot(e.clientX - cx, e.clientY - cy) > Math.max(b.width * .75, 70) || Date.now() - last < 350) return;
      last = Date.now(); dodges++;
      const v = btn.closest(".voucher").getBoundingClientRect();
      const maxX = v.width / 2 - b.width / 2 - 16;
      let dir = e.clientX < cx ? 1 : -1;
      let nx = pos.x + dir * (110 + Math.random() * 50);
      if (Math.abs(nx) > maxX) nx = pos.x - dir * (110 + Math.random() * 50);
      pos = { x: clamp(nx, -maxX, maxX), y: clamp(pos.y + (Math.random() < .5 ? -1 : 1) * (14 + Math.random() * 20), -30, 20) };
      btn.style.transform = `translate(${pos.x}px, ${pos.y}px) rotate(${dir * 4}deg)`;
      btn.textContent = dodges === 1 ? "🎁 Récupérer 😏" : "🎁 Bon… d'accord 🙄";
      if (dodges === 2) setTimeout(() => { btn.style.transform = `translate(${pos.x}px, ${pos.y}px)`; }, 300);
    };
    document.addEventListener("mousemove", onMove);
  }

  // 😈 sur téléphone : "T'es sûre ?" → "Vraiment ?" → "Bon allez…" → récupéré
  function prankTaps(btn, done) {
    const steps = ["T'es sûre ? 🤨", "Vraiment ? 😳", "Bon allez… 🙄"];
    const i = +(btn.dataset.step || 0);
    if (i >= steps.length) return;
    btn.textContent = steps[i];
    btn.dataset.step = i + 1;
    btn.animate([{ transform: "scale(1)" }, { transform: "scale(1.08) rotate(-2deg)" }, { transform: "scale(1)" }], { duration: 300 });
    buzz(20);
    if (i === steps.length - 1) { btn.disabled = true; setTimeout(done, 1200); }
  }

  function pickDate(a, back) {
    const r = rewardOf(a), c = claimOf(a.id) || {};
    const today = new Date(); const iso = d => d.toISOString().slice(0, 10);
    openSheet(`<h2 class="day-title">🎉 Bon récupéré !</h2>
      <p class="day-sub">Quand veux-tu l'utiliser ?</p>
      <div class="v-mini"><span>${esc(r.icon || "🎁")}</span><b>${esc(r.title)}</b></div>
      <div class="date-form">
        <label><span>📅 Date</span><input type="date" id="cl-date" min="${iso(today)}" value="${esc(c.date || "")}"></label>
        <label><span>🕗 Heure <small>(optionnel)</small></span><input type="time" id="cl-time" value="${esc(c.time || "")}"></label>
      </div>
      <div class="v-actions"><button class="btn btn-ghost" id="cl-later">Choisir plus tard</button><button class="btn btn-gold" id="cl-ok">Valider</button></div>`);
    $("#cl-later").addEventListener("click", back);
    $("#cl-ok").addEventListener("click", () => {
      const date = $("#cl-date").value, time = $("#cl-time").value;
      if (!date) { $("#cl-date").animate([{ transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }], { duration: 250 }); toast("📅", "Oups", "Choisis une date (ou « plus tard »)"); return; }
      state.claims[a.id] = { ...(state.claims[a.id] || { at: Date.now() }), date, time };
      save();
      openSheet(`<h2 class="day-title">C'est noté ! 💕</h2>
        <div class="v-mini"><span>${esc(r.icon || "🎁")}</span><b>${esc(r.title)}</b></div>
        <p class="day-sub" style="font-size:17px;margin-top:14px">📅 ${esc(whenText(state.claims[a.id]))}</p>
        <div class="v-actions"><button class="btn btn-primary" id="cl-share">💌 Prévenir ${esc(HIS())}</button><button class="btn btn-ghost" id="cl-back">Mes bons</button></div>`);
      $("#cl-share").addEventListener("click", () => shareClaim(a));
      $("#cl-back").addEventListener("click", back);
    });
  }

  async function shareClaim(a) {
    const r = rewardOf(a), c = claimOf(a.id);
    const text = `🎟️ J'utilise mon bon « ${r.title} »${c && c.date ? " le " + whenText(c) : ""} ! Prépare-toi 😘`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  }

  function toast(icon, small, text) {
    const t = el(`<div class="toast"><span class="ic">${icon}</span><div><small>${esc(small)}</small><b>${esc(text)}</b></div></div>`);
    $("#toasts").appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 450); }, 3400);
  }

  const unknownHTML = c => `<div class="card unknown"><div class="card-in"><div class="card-frame"><span class="q">?</span></div><div class="unum">#${String(c.num).padStart(3, "0")}</div></div></div>`;

  function packHTML(d, name, count, o = {}) {
    const flakes = [[8, 30], [84, 26], [14, 70], [80, 66], [50, 84], [26, 44], [72, 46]]
      .map(([x, y], i) => `<i style="left:${x}%;top:${y}%">${o.cls ? (i % 2 ? "❤" : "✦") : i % 2 ? "❄" : "✦"}</i>`).join("");
    return `<div class="pack-wrap"><div class="pack${o.cls ? " " + o.cls : ""}"><div class="pack-skin">
        <div class="pack-edge l"></div><div class="pack-edge r"></div>
        <div class="pack-snow">${flakes}</div>
        <div class="pack-logo"><small>L'AVENT DE</small><b>${esc(C.herName)}</b></div>
        <div class="pack-emblem"><div><span>${esc(o.top || "JOUR")}</span><b>${esc(o.big || d)}</b></div></div>
        <div class="pack-name">${esc(name)}</div>
        <div class="pack-count">${count} CARTES</div>
        <div class="pack-tear"></div>
        <div class="pack-sheen"></div>
      </div></div></div>`;
  }

  /* ---------------- holo : appuyer et bouger la carte ---------------- */
  // La carte reste droite. On l'incline en appuyant dessus et en bougeant le doigt
  // (ou en survolant à la souris). Un simple appui court = onTap.
  function bindTilt(wrap, { onTap } = {}) {
    let st = null, raf = 0, next = null;
    const apply = () => {
      raf = 0;
      const c = $(".card", wrap); if (!c || !next) return;
      const [x, y, anim] = next;
      const ci = $(".card-in", c);
      if (ci) ci.style.transition = anim === "soft" ? "transform .12s linear" : anim ? "transform .5s cubic-bezier(.2, .9, .3, 1.3)" : "none";
      c.style.setProperty("--ry", (x * 18).toFixed(2) + "deg");
      c.style.setProperty("--rx", (-y * 18).toFixed(2) + "deg");
      c.style.setProperty("--mx", (50 + x * 48).toFixed(1) + "%");
      c.style.setProperty("--my", (50 + y * 48).toFixed(1) + "%");
    };
    const set = (x, y, anim) => { next = [x, y, anim]; if (!raf) raf = requestAnimationFrame(apply); };
    const pos = e => {
      const c = $(".card", wrap); const r = c.getBoundingClientRect();
      return [clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1)];
    };
    wrap.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      st = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
      try { wrap.setPointerCapture(e.pointerId); } catch (_) { }
    });
    wrap.addEventListener("pointermove", e => {
      if (!$(".card", wrap)) return;
      if (!st) { if (e.pointerType === "mouse") { wrap.classList.add("tilting"); set(...pos(e), false); } return; }
      if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) { st.moved = true; wrap.classList.add("tilting"); }
      if (st.moved) set(...pos(e), false);
    });
    const release = isTap => {
      st = null;
      wrap.classList.remove("tilting");
      set(0, 0, true);
      if (isTap && onTap) onTap();
    };
    wrap.addEventListener("pointerup", () => { if (!st) return; release(!st.moved && Date.now() - st.t < 650); });
    wrap.addEventListener("pointercancel", () => { if (st) release(false); });
    wrap.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !st) { wrap.classList.remove("tilting"); set(0, 0, true); } });
    // gyroscope : la carte part droite (recalibrage), puis suit les mouvements du téléphone
    wrap._gyro = (x, y) => { if (st && st.moved) return; wrap.classList.add("tilting"); set(x, y, "soft"); };
    tiltWraps.add(wrap);
    gyroBase = null;
  }

  const tiltWraps = new Set();
  let gyroBase = null;
  window.addEventListener("deviceorientation", e => {
    if (e.beta == null || !tiltWraps.size) return;
    const b = e.beta, g = e.gamma || 0;
    if (!gyroBase) gyroBase = { b, g };
    // la position "droite" suit lentement la façon dont elle tient le téléphone
    gyroBase.b += (b - gyroBase.b) * .02; gyroBase.g += (g - gyroBase.g) * .02;
    const x = clamp((g - gyroBase.g) / 20, -1, 1), y = clamp((b - gyroBase.b) / 20, -1, 1);
    tiltWraps.forEach(w => { if (!w.isConnected) tiltWraps.delete(w); else w._gyro(x, y); });
  });
  // iPhone : l'accès au gyroscope doit être demandé lors d'un appui
  let askedGyro = false;
  function askGyro() {
    if (askedGyro) return; askedGyro = true;
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        DeviceOrientationEvent.requestPermission().catch(() => { });
      }
      // secouer le téléphone (boule à neige)
      if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
        DeviceMotionEvent.requestPermission().catch(() => { });
      }
    } catch (e) { }
  }
  document.addEventListener("click", askGyro, { once: true, capture: true });

  /* ---------------- neige ---------------- */
  (function snow() {
    const box = $("#snow"); const n = window.innerWidth < 600 ? 16 : 34;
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
    updateBadge();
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
        <div class="quiz-opts">${day.quiz.options.map((o, i) => o ? `<button data-i="${i}">${esc(o)}</button>` : "").join("")}</div>
        <p class="quiz-msg"></p></div>`;
      openSheet(html);
      $$(".quiz-opts button").forEach(b => b.addEventListener("click", () => {
        const i = +b.dataset.i;
        if (i === +day.quiz.answer) {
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
      <div class="boosters">${day.boosters.map((b, i) => `<button class="booster-btn${state.opened[bid(d, i)] ? " opened" : ""}" data-i="${i}">${packHTML(d, b.name, b.cards.length)}<span class="lbl">${esc(b.name)}</span></button>`).join("")}</div>`;
    const got = day.boosters.flatMap((b, i) => state.opened[bid(d, i)] ? b.cards : []).filter(id => BY_ID[id]);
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

  function showCard(id, isReward, mirror) {
    const c = BY_ID[id]; if (!c) return;
    const r = RAR[c.rarity];
    const n = mirror ? state.mirror[id] : state.owned[id];
    const other = mirror ? state.owned[id] : state.mirror[id];
    openSheet(`${isReward ? `<h2 class="day-title" style="text-align:center">🗝️ Récompense secrète</h2>` : ""}
      <div class="detail-card tiltable">${cardHTML(c, mirror ? { mirror: true } : {})}</div>
      <p class="tilt-tip">Incline ton téléphone ou bouge la carte du doigt ✨</p>
      <div class="detail-info">
        <span class="detail-rarity" style="color:${r.color}">${mirror ? "💗 Version miroir · " : ""}${r.label}</span>
        <h2 class="day-title" style="font-size:24px">${esc(c.title)}</h2>
        ${c.anecdote ? `<p class="detail-anec">${esc(c.anecdote)}</p>` : ""}
        <p class="detail-meta">${[c.date, c.place].filter(Boolean).map(esc).join(" · ")}${n > 1 ? " · possédée ×" + n : ""}</p>
        ${other ? `<button class="v-link mirror-switch" id="mirror-switch">${mirror ? "Voir la carte normale" : "💗 Voir la version miroir"}</button>` : ""}
      </div>`);
    const wrap = $(".detail-card");
    bindTilt(wrap);
    const sw = $("#mirror-switch"); if (sw) sw.addEventListener("click", () => showCard(id, false, !mirror));
    Eggs.onCard(c, wrap);
  }

  /* ---------------- ouverture d'un booster ---------------- */
  // attend un "tap" (appui sans glisser) sur un élément
  const tapOn = node => new Promise(res => {
    let sx = 0, sy = 0;
    const down = e => { sx = e.clientX; sy = e.clientY; };
    const up = e => {
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < 12) { node.removeEventListener("pointerdown", down); node.removeEventListener("pointerup", up); res(); }
    };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointerup", up);
  });

  // carte révélée : appuyer-bouger = incliner (holo), simple appui = carte suivante
  const tiltThenTap = (front, sc) => new Promise(res => {
    bindTilt(front, {
      onTap: () => {
        sc.classList.add("fly");
        sc.style.transform = "translateX(-130vw) rotate(-18deg)";
        setTimeout(res, 380);
      }
    });
  });

  // découpe du booster : glisser le doigt le long des pointillés
  const sliceOpen = (packEl, hintEl) => new Promise(res => {
    const trail = $(".slice-trail", packEl), hand = $(".slice-hand", packEl);
    let active = false, minX = 0, maxX = 0, done = false, taps = 0;
    const rel = e => { const r = packEl.getBoundingClientRect(); return { x: clamp(e.clientX - r.left, 0, r.width), w: r.width }; };
    const draw = () => { trail.style.left = minX + "px"; trail.style.width = (maxX - minX) + "px"; };
    packEl.addEventListener("pointerdown", e => {
      if (done) return;
      active = true; packEl.classList.remove("floating");
      try { packEl.setPointerCapture(e.pointerId); } catch (_) { }
      const { x } = rel(e); minX = maxX = x; draw();
      trail.classList.add("on"); if (hand) hand.remove();
    });
    packEl.addEventListener("pointermove", e => {
      if (!active || done) return;
      const { x, w } = rel(e);
      const before = maxX - minX;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); draw();
      if (maxX - minX > before + 18) buzz(4);
      if (maxX - minX > w * 0.7) {
        done = true; active = false;
        trail.classList.remove("on"); trail.classList.add("done");
        res();
      }
    });
    const end = () => {
      if (!active || done) return;
      active = false; trail.classList.remove("on");
      if (maxX - minX < 10) {
        taps++;
        packEl.classList.remove("shake"); void packEl.offsetWidth; packEl.classList.add("shake");
        hintEl.textContent = taps > 1 ? "Glisse ton doigt de gauche à droite sur les pointillés ✂️" : "Glisse le long des pointillés ✂️";
      }
    };
    packEl.addEventListener("pointerup", end);
    packEl.addEventListener("pointercancel", end);
  });

  function openBooster(d, i) {
    const b = DAYS[d].boosters[i];
    const cards = b.cards.map(id => BY_ID[id]).filter(Boolean);
    return runPack(cards, packHTML(d, b.name, cards.length), {
      isNew: c => !state.owned[c.id],
      onCut: () => {
        state.opened[bid(d, i)] = Date.now();
        if (isToday(d)) state.onTime[d] = true;
        cards.forEach(c => { state.owned[c.id] = (state.owned[c.id] || 0) + 1; });
      },
      onClose: () => closeOpening(d)
    });
  }

  async function runPack(cards, pack, { isNew: isNewFn, onCut, onClose, mirror }) {
    cards = [...cards].sort((a, z) => RAR[a.rarity].rank - RAR[z.rarity].rank);
    const isNew = {};
    cards.forEach(c => { isNew[c.id] = isNewFn(c); });
    const co = mirror ? { mirror: true } : {};

    // précharger les photos pendant qu'elle découpe le paquet (évite les saccades au retournement)
    cards.forEach(c => { if (c.img) { const im = new Image(); im.decoding = "async"; im.src = c.img; if (im.decode) im.decode().catch(() => { }); } });

    $("#sheet").hidden = true;
    const ov = $("#opening");
    // la pile : la première carte à révéler est au-dessus, cartes bien droites
    const stackHTML = cards.map((c, k) => `<div class="sc" data-k="${k}" style="z-index:${100 - k};transform:translateY(${Math.min(k, 3) * 4}px)">
        <div class="flipper"><div class="face-back"><div class="card-back${RAR[c.rarity].rank >= 3 ? " hint-high" : ""}${c.rarity === "supreme" ? " hint-supreme" : ""}${mirror ? " cb-mirror" : ""}"><div class="cb-logo"><i>${mirror ? "💗" : "🎄"}</i>L'Avent</div></div></div>
        <div class="face-front tiltable">${cardHTML(c, co)}</div></div></div>`).join("");
    ov.innerHTML = `<button class="op-close" aria-label="Fermer">✕</button>
      <div class="op-stage">
        <div class="stack">${stackHTML}</div>
        <div class="op-pack floating">
          <div class="pack-part body">${pack}</div>
          <div class="pack-part cap">${pack}</div>
          <div class="slice-trail"></div>
          <div class="slice-hand">👆</div>
        </div>
      </div>
      <p class="op-hint">Glisse ton doigt le long des pointillés pour ouvrir ✂️</p>`;
    ov.hidden = false;
    document.body.style.overflow = "hidden";
    $(".op-close", ov).addEventListener("click", onClose);

    const packEl = $(".op-pack", ov), hint = $(".op-hint", ov), stack = $(".stack", ov);
    await sliceOpen(packEl, hint);

    // on enregistre tout de suite (si elle ferme en plein milieu, rien n'est perdu)
    onCut();
    save();

    buzz([30, 30, 60]);
    hint.textContent = "";
    packEl.classList.add("cut");
    packEl.appendChild(el(`<div class="pack-light"></div>`));
    await wait(450);
    stack.classList.add("show");
    packEl.classList.add("drop");
    await wait(700);
    packEl.remove();

    const counter = el(`<div class="op-counter"></div>`); ov.appendChild(counter);
    const scs = $$(".sc", stack);
    for (let k = 0; k < cards.length; k++) {
      const c = cards[k], rank = RAR[c.rarity].rank, sc = scs[k];
      counter.textContent = (k + 1) + " / " + cards.length;
      sc.style.transform = "";
      hint.textContent = rank >= 3 ? "✨ Quelque chose brille… touche pour retourner" : "Touche pour retourner";
      await tapOn(sc);
      if (rank >= 3) {
        hint.textContent = "";
        sc.style.setProperty("--charge", c.rarity === "chromatique" ? "rgba(255,122,217,.95)" : c.rarity === "supreme" ? "rgba(90,200,255,.95)" : c.rarity === "mythique" ? "rgba(255,59,92,.95)" : "rgba(240,183,64,.95)");
        sc.classList.add("charging"); buzz([40, 40, 40, 40, 40]);
        if (c.rarity === "supreme") { hint.textContent = "🐾 … une présence légendaire approche …"; buzz([60, 40, 60, 40, 60, 40, 120]); }
        await wait(c.rarity === "supreme" ? 1900 : rank >= 4 ? 1400 : 1000);
        sc.classList.remove("charging");
      }
      sc.classList.add("half");
      await wait(200);
      sc.classList.add("flipped");
      sc.classList.remove("half");
      if (rank >= 3) celebrate(ov, c.rarity);
      else if (rank === 2) buzz(30);
      await wait(350);
      const r = RAR[c.rarity];
      sc.appendChild(el(`<div class="rarity-banner" style="color:${r.color}">${r.sym} ${r.label}</div>`));
      sc.appendChild(el(`<span class="new-badge${isNew[c.id] ? "" : " dup"}">${isNew[c.id] ? "NOUVEAU" : "Doublon"}</span>`));
      hint.textContent = (k < cards.length - 1 ? "Touche pour la suivante" : "Touche pour voir ton butin") + " · incline-la pour la faire briller ✨";
      await tiltThenTap($(".face-front", sc), sc);
      $$(".rays", ov).forEach(x => x.remove());
    }
    counter.remove();

    // résumé
    $(".op-stage", ov).remove(); hint.remove();
    const sum = el(`<div class="summary"><h2>Ton butin 🎁</h2><div class="summary-grid">${cards.map((c, n) =>
      `<div style="animation-delay:${n * 90}ms">${cardHTML(c, { mini: true, ...co })}${isNew[c.id] ? '<span class="new-badge">NEW</span>' : ""}</div>`).join("")}</div>
      <button class="btn btn-gold">Ajouter à ma collection</button></div>`);
    ov.appendChild(sum);
    $(".btn", sum).addEventListener("click", onClose);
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
      supreme: ["#ffd76a", "#5ac8ff", "#fff", "#fff3c4", "#8a7dff"],
      mythique: ["#ff3b5c", "#ffd1dc", "#fff", "#ff8fa3"]
    }[rarity] || ["#fff"];
    const rays = el(`<div class="rays${rarity === "supreme" ? " rays-supreme" : ""}"></div>`);
    if (rarity === "chromatique") rays.style.setProperty("--ray", "rgba(255,122,217,.25)");
    if (rarity === "supreme") { rays.style.setProperty("--ray", "rgba(255,215,106,.28)"); ov.appendChild(el(`<div class="sup-title">🐾 VIC SUPRÊME 🐾</div>`)); setTimeout(() => $$(".sup-title", ov).forEach(x => x.remove()), 2600); }
    if (rarity === "mythique") rays.style.setProperty("--ray", "rgba(255,59,92,.25)");
    ov.insertBefore(rays, ov.firstChild);
    const flash = el(`<div class="flash"></div>`); ov.appendChild(flash); setTimeout(() => flash.remove(), 800);
    const n = rarity === "legendaire" ? 40 : rarity === "supreme" ? 90 : 70;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span"); p.className = "particle";
      const a = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 260;
      p.style.setProperty("--dx", Math.cos(a) * dist + "px");
      p.style.setProperty("--dy", Math.sin(a) * dist + "px");
      p.style.background = colors[i % colors.length];
      if (rarity === "mythique" && i % 3 === 0) { p.textContent = "❤"; p.style.background = "none"; p.style.color = colors[0]; p.style.fontSize = "16px"; }
      if (rarity === "supreme" && i % 3 === 0) { p.textContent = "🐾"; p.style.background = "none"; p.style.fontSize = "18px"; }
      p.style.animationDelay = Math.random() * 150 + "ms";
      ov.appendChild(p); setTimeout(() => p.remove(), 1600);
    }
    buzz([80, 50, 160]);
  }

  /* ---------------- collection ---------------- */
  let filter = "all";
  function renderCollection() {
    const owned = uniqueOwned(), total = TOTAL();
    $("#coll-count").innerHTML = `${owned} / ${total} cartes<div class="coll-bar"><i style="width:${(owned / total * 100).toFixed(1)}%"></i></div>`;
    const mirrors = CARDS.filter(c => state.mirror[c.id]);
    $("#rar-summary").innerHTML = Object.entries(RAR).map(([k, r]) => {
      const n = CARDS.filter(c => c.rarity === k && state.owned[c.id]).length;
      return n ? `<span class="rar-chip" style="color:${r.color}">${r.sym} ${r.label} × ${n}</span>` : "";
    }).join("") + (mirrors.length ? `<span class="rar-chip" style="color:#ff7ab8">💗 Miroirs × ${mirrors.length}</span>` : "");

    const cats = Object.keys(CATS).filter(k => CARDS.some(c => c.category === k) && (k !== "secret" || state.owned.secret));
    if (filter === "mirror" && !mirrors.length) filter = "all";
    const chips = $("#chips"); chips.innerHTML = "";
    [["all", "Tout"], ["owned", "Mes cartes"], ...(mirrors.length ? [["mirror", "💗 Miroirs"]] : []), ...cats.map(k => [k, CATS[k].icon + " " + CATS[k].label])].forEach(([k, label]) => {
      const b = el(`<button class="chip${filter === k ? " active" : ""}">${esc(label)}</button>`);
      b.addEventListener("click", () => { filter = k; renderCollection(); Eggs.onChip(k); });
      chips.appendChild(b);
    });

    if (filter === "mirror") {
      const g = $("#coll-grid"); g.innerHTML = "";
      mirrors.forEach(c => {
        const item = el(`<div class="coll-item">${cardHTML(c, { mini: true, mirror: true })}${state.mirror[c.id] > 1 ? `<span class="count">×${state.mirror[c.id]}</span>` : ""}</div>`);
        item.addEventListener("click", () => showCard(c.id, false, true));
        g.appendChild(item);
      });
      return;
    }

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
    // cadeaux à ouvrir (succès débloqués pas encore découverts)
    const gifts = unseenAch();
    if (gifts.length) {
      box.appendChild(el(`<div class="ach-head">🎁 ${gifts.length > 1 ? gifts.length + " cadeaux t'attendent" : "Un cadeau t'attend"}</div>`));
      const gw = el(`<div class="gifts"></div>`);
      gifts.forEach((a, i) => {
        const g = el(`<button class="gift-tile" style="animation-delay:${i * 120}ms"><span class="gt-ic">🎁</span><span class="gt-t">Succès débloqué !<small>Touche pour l'ouvrir</small></span></button>`);
        g.addEventListener("click", () => openGift(a));
        gw.appendChild(g);
      });
      box.appendChild(gw);
    }
    const won = ACH.filter(a => state.ach[a.id] && state.achSeen[a.id] && rewardOf(a));
    if (won.length) {
      const left = won.filter(a => !state.used[a.id]).length;
      box.appendChild(el(`<div class="ach-head">🎟️ Mes bons <small>${left} à utiliser · ${won.length - left} utilisé${won.length - left > 1 ? "s" : ""}</small></div>`));
      const wallet = el(`<div class="wallet"></div>`);
      won.forEach(a => {
        const r = rewardOf(a);
        const c = claimOf(a.id);
        const status = state.used[a.id] ? "utilisé" : !c ? "à récupérer" : c.date ? "📅 " + new Date(c.date + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "date à choisir";
        const b = el(`<button class="wallet-item${state.used[a.id] ? " used" : ""}${!c && !state.used[a.id] ? " fresh" : ""}"><span class="wi-ic">${esc(r.icon || "🎁")}</span><span class="wi-t">${esc(r.title)}<small>${esc(status)}</small></span></button>`);
        b.addEventListener("click", () => showVouchers([a], false));
        wallet.appendChild(b);
      });
      box.appendChild(wallet);
      box.appendChild(el(`<div class="ach-head">🏆 Succès</div>`));
    }
    if (gifts.length && !won.length) box.appendChild(el(`<div class="ach-head">🏆 Succès</div>`));
    ACH.forEach(a => {
      if (state.ach[a.id] && !state.achSeen[a.id]) return; // encore emballé
      const done = !!state.ach[a.id];
      const secret = a.hidden && !done;
      let p = a.prog && !done ? a.prog() : null;
      if (secret && p && !p[0]) p = null;
      const r = rewardOf(a);
      const row = el(`<div class="ach${done ? " done" : ""}"><div class="ic">${secret ? "❔" : a.icon}</div><div class="ach-body">
        <h3>${secret ? "Succès secret" : esc(a.title)}</h3><p>${secret ? esc(a.hint || "Continue à ouvrir des boosters…") : esc(a.desc)}</p>
        ${p ? `<div class="prog">${p[0]} / ${p[1]}</div>` : ""}
        ${r ? (done ? `<div class="ach-reward won">🎟️ ${esc(r.title)} · voir le bon</div>` : `<div class="ach-reward">🎁 Récompense mystère</div>`) : ""}
      </div></div>`);
      if (done && r) { row.classList.add("clickable"); row.addEventListener("click", () => showVouchers([a], false)); }
      box.appendChild(row);
    });
  }

  /* ---------------- easter eggs ---------------- */
  const Eggs = (() => {
    const LIST = {
      mirror: "Le cœur des heures miroir",
      fireworks: "Le feu d'artifice de 14h07",
      storm: "La tempête sous le titre",
      vic: "Les pattes de Vic",
      singe: "Le singinou caché",
      globe: "La boule à neige",
      night: "La couche-tard",
      dance: "Personne ne met Pauline dans un coin",
      queso: "La pluie de queso"
    };
    const QUESO = "a00d52243f97dba5c7cd716d8a675cb4e1db62ca6f14c25ebee868bd17ec2bfc";
    const LOVE = [
      "Heure miroir = je pense à toi 💭", "Un bisou à récupérer ce soir 😘", "Tu es ma personne préférée 💕",
      "Je t'aime un peu plus qu'à l'heure miroir d'avant", "Tu as encore attrapé mon cœur… comme d'habitude 😌",
      "Tu me manques déjà (même si on s'est vus ce matin)"
    ];
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const pad2 = n => String(n).padStart(2, "0");
    const dayKey = (t = now()) => t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate());
    const appOn = () => !$("#app").hidden && !document.hidden;
    const busy = () => !$("#opening").hidden;

    function found(id) {
      if (!LIST[id] || state.eggs[id]) return;
      state.eggs[id] = Date.now(); save();
      const n = eggCount(), total = Object.keys(LIST).length;
      setTimeout(() => toast("🥚", "Secret trouvé · " + n + " / " + total, LIST[id]), 1200);
      checkAchievements();
    }

    /* --- petits effets plein écran --- */
    function layer(ms, cls = "") {
      const l = el(`<div class="fx-layer ${cls}"></div>`);
      document.body.appendChild(l);
      setTimeout(() => { l.classList.add("out"); setTimeout(() => l.remove(), 500); }, ms);
      return l;
    }
    function burst(l, x, y, colors, n, { glyph, dist = 150, from = 0, to = Math.PI * 2, size = 8 } = {}) {
      for (let i = 0; i < n; i++) {
        const p = document.createElement("span"); p.className = "particle";
        const a = from + Math.random() * (to - from), d = dist * (.4 + Math.random() * .6);
        p.style.left = x + "px"; p.style.top = y + "px";
        p.style.width = p.style.height = size + "px";
        p.style.setProperty("--dx", Math.cos(a) * d + "px");
        p.style.setProperty("--dy", Math.sin(a) * d + "px");
        if (glyph && i % 3 === 0) { p.textContent = glyph; p.style.background = "none"; p.style.color = colors[0]; p.style.fontSize = "18px"; }
        else p.style.background = colors[i % colors.length];
        p.style.animationDelay = Math.random() * 120 + "ms";
        l.appendChild(p); setTimeout(() => p.remove(), 1700);
      }
    }
    function rain(glyphs, n, spread, { min = 2.2, max = 4, size = [22, 40], cls = "" } = {}) {
      const l = layer(spread + max * 1000, cls);
      for (let i = 0; i < n; i++) {
        const s = el(`<span class="drop">${pick(glyphs)}</span>`);
        s.style.left = Math.random() * 100 + "%";
        s.style.fontSize = size[0] + Math.random() * (size[1] - size[0]) + "px";
        s.style.animationDuration = min + Math.random() * (max - min) + "s";
        s.style.animationDelay = Math.random() * spread + "ms";
        s.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
        s.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
        l.appendChild(s);
      }
      return l;
    }
    function bigText(l, html, cls = "") { l.appendChild(el(`<div class="fx-text ${cls}">${html}</div>`)); }

    /* --- 💗 le cœur des heures miroir (10h10, 11h11 … 20h20) --- */
    let heart = null;
    const mirrorHour = (t = now()) => { const h = t.getHours(); return h >= 10 && h <= 20 && t.getMinutes() === h ? h : 0; };
    function spawnHeart(forced) {
      if (heart || $("#app").hidden) return;
      const t = now(), h = mirrorHour(t) || t.getHours();
      const btn = el(`<button class="love-heart" aria-label="Attrape le cœur"><span>💗</span></button>`);
      document.body.appendChild(btn);
      const ph = Math.random() * 6.28, t0 = performance.now();
      let raf = 0;
      const step = ts => {
        const k = (ts - t0) / 1000;
        const x = (window.innerWidth - 70) * (.5 + .46 * Math.sin(k * .9 + ph));
        const y = (window.innerHeight - 70) * (.5 + .4 * Math.sin(k * .61 + ph * 2));
        btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(Math.sin(k * 3) * 14).toFixed(1)}deg)`;
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      heart = { btn, h, slot: dayKey(t) + "-" + h, forced, until: Date.now() + 60000, stop() { cancelAnimationFrame(raf); btn.remove(); heart = null; } };
      btn.addEventListener("click", e => { e.stopPropagation(); catchHeart(); });
    }
    function catchHeart() {
      const { btn, h, slot, forced } = heart;
      const r = btn.getBoundingClientRect();
      heart.stop();
      state.heartSlots[slot] = 1;
      const l = layer(1600);
      burst(l, r.left + r.width / 2, r.top + r.height / 2, ["#ff5fa2", "#ffd1e6", "#fff"], 36, { glyph: "❤", dist: 170 });
      buzz([20, 30, 70]);
      const hh = pad2(h) + "h" + pad2(h), day = dayKey();
      if (!COLLECTIBLE.some(c => state.owned[c.id])) { save(); toast("💗", hh, "Ouvre ton premier booster : le prochain cœur t'apportera une surprise"); found("mirror"); return; }
      if (state.heartDays[day] && !forced) { save(); toast("💗", hh, pick(LOVE)); found("mirror"); return; }
      state.heartDays[day] = hh; save();
      setTimeout(() => { closeSheet(); openMirrorBooster(hh); found("mirror"); }, 550);
    }
    // 3 cartes déjà obtenues, en version miroir (d'abord celles qu'elle n'a pas encore en miroir)
    function openMirrorBooster(hh) {
      const owned = COLLECTIBLE.filter(c => state.owned[c.id]);
      const shuffled = a => a.map(c => [Math.random(), c]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const cards = [...shuffled(owned.filter(c => !state.mirror[c.id])), ...shuffled(owned.filter(c => state.mirror[c.id]))].slice(0, 3);
      runPack(cards, packHTML(0, "Booster miroir", cards.length, { top: hh, big: "💗", cls: "pack-mirror" }), {
        mirror: true,
        isNew: c => !state.mirror[c.id],
        onCut: () => cards.forEach(c => { state.mirror[c.id] = (state.mirror[c.id] || 0) + 1; }),
        onClose: () => { closeOpening(null); toast("💗", "Booster miroir", "Tes cartes miroir sont dans la collection"); }
      });
    }

    /* --- 🎆 14h07 : feu d'artifice (votre date) --- */
    let fwDay = "";
    function fireworks() {
      const l = layer(4800, "fx-dark");
      bigText(l, `14 · 07<small>notre date 💕</small>`, "fx-date");
      const cols = [["#ff3b5c", "#fff", "#ffd1dc"], ["#4f7bff", "#fff", "#b9d0ff"], ["#f0b740", "#fff3c4", "#fff"], ["#ff7ad9", "#ffd1e6", "#fff"]];
      for (let i = 0; i < 9; i++) setTimeout(() => {
        burst(l, window.innerWidth * (.15 + Math.random() * .7), window.innerHeight * (.12 + Math.random() * .4), pick(cols), 34, { glyph: i % 3 ? "" : "❤", dist: 130 + Math.random() * 60, size: 6 });
        buzz(15);
      }, 250 + i * 380);
      found("fireworks");
    }

    /* --- ❄️ 7 appuis sur le titre : tempête de neige + chocolat qui déborde --- */
    let titleTaps = [];
    function storm() {
      rain(["❄", "❅", "•", "❆"], 150, 2600, { min: 1.4, max: 2.8, size: [10, 30], cls: "fx-white" });
      const l = layer(4200);
      const mug = el(`<div class="fx-mug">☕</div>`); l.appendChild(mug);
      setTimeout(() => {
        const r = mug.getBoundingClientRect();
        for (let k = 0; k < 4; k++) setTimeout(() => burst(l, r.left + r.width * .45, r.top + r.height * .25, ["#6b3a1f", "#8a4b26", "#f3e1c4", "#fff"], 22, { dist: 140, from: -Math.PI * .95, to: -Math.PI * .05, size: 11 }), k * 260);
        bigText(l, "Ça déborde ! ☃️", "fx-low");
      }, 900);
      buzz([40, 60, 40]);
      found("storm");
    }

    /* --- 🐾 appui long sur une carte de Vic --- */
    function paws() {
      const l = layer(3600);
      const w = window.innerWidth, h = window.innerHeight;
      for (let i = 0; i < 9; i++) {
        const p = el(`<span class="fx-paw">🐾</span>`);
        p.style.left = (w * .08 + (w * .8) * i / 8 + (i % 2 ? 18 : -18)) + "px";
        p.style.top = (h * .82 - (h * .6) * i / 8) + "px";
        p.style.animationDelay = i * 170 + "ms";
        l.appendChild(p);
      }
      l.appendChild(el(`<span class="fx-dog">🐕</span>`));
      bigText(l, "Ouaf ! 🐶");
      buzz([30, 80, 30]);
      found("vic");
    }

    /* --- 🐒 5 appuis sur le filtre Singinou --- */
    let chipTaps = [];
    function singe() {
      const l = layer(3800);
      l.appendChild(el(`<div class="fx-monkey"><span class="bubble">Ouh ouh ah ah ! 🍌</span>🐒</div>`));
      buzz([20, 40, 20, 40]);
      found("singe");
    }

    /* --- 🔮 secouer le téléphone : boule à neige --- */
    const ori = { b: 60, g: 0, at: 0 };
    let globeOn = false;
    function globe() {
      if (globeOn) return; globeOn = true;
      const l = layer(9000, "fx-globe");
      const W = window.innerWidth, H = window.innerHeight;
      const fl = Array.from({ length: 70 }, () => {
        const s = el(`<span class="g-flake">${Math.random() < .3 ? "❄" : "•"}</span>`);
        s.style.fontSize = 8 + Math.random() * 14 + "px";
        l.appendChild(s);
        return { s, x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * 18, vy: (Math.random() - .5) * 18, m: .4 + Math.random() * .6 };
      });
      bigText(l, "❄ Boule à neige ❄<small>incline ton téléphone</small>", "fx-low");
      const t0 = performance.now();
      const step = ts => {
        const live = Date.now() - ori.at < 1500;
        const gx = live ? clamp((ori.g || 0) / 45, -1, 1) : 0, gy = live ? clamp((ori.b ?? 60) / 60, -1, 1) : .6;
        for (const f of fl) {
          f.vx = (f.vx + gx * .12 * f.m) * .97; f.vy = (f.vy + gy * .12 * f.m) * .97;
          f.x += f.vx; f.y += f.vy;
          if (f.x < 0 || f.x > W) { f.vx *= -.6; f.x = clamp(f.x, 0, W); }
          if (f.y < 0 || f.y > H) { f.vy *= -.4; f.y = clamp(f.y, 0, H); }
          f.s.style.transform = `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0)`;
        }
        if (ts - t0 < 9000 && l.isConnected) requestAnimationFrame(step); else globeOn = false;
      };
      requestAnimationFrame(step);
      found("globe");
    }
    let shakes = [];
    window.addEventListener("devicemotion", e => {
      if (!appOn() || busy() || globeOn) return;
      const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
      let m;
      if (a) m = Math.hypot(a.x, a.y, a.z);
      else { const g = e.accelerationIncludingGravity; if (!g || g.x == null) return; m = Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81); }
      if (m < 16) return;
      const t = Date.now();
      if (shakes.length && t - shakes[shakes.length - 1] < 120) return;
      shakes = shakes.filter(x => t - x < 1500); shakes.push(t);
      if (shakes.length >= 3) { shakes = []; globe(); }
    });

    /* --- 💃 Dirty Dancing : tourner le téléphone sur le côté --- */
    let danceWrap = null, sideSince = 0, danced = 0;
    function dance() {
      if (!danceWrap || !danceWrap.isConnected || Date.now() - danced < 5000) return;
      danced = Date.now();
      const card = $(".card", danceWrap);
      card.classList.remove("dancing"); void card.offsetWidth; card.classList.add("dancing");
      const l = rain(["🎶", "🎵", "💃", "✨"], 26, 1800, { min: 2.5, max: 4, size: [20, 34] });
      bigText(l, "Personne ne met Pauline dans un coin 💃", "fx-low");
      buzz([30, 30, 30, 30, 30, 30]);
      found("dance");
    }
    window.addEventListener("deviceorientation", e => {
      if (e.beta == null) return;
      ori.b = e.beta; ori.g = e.gamma || 0; ori.at = Date.now();
      if (!danceWrap || !danceWrap.isConnected) { sideSince = 0; return; }
      if (Math.abs(ori.g) > 55) { if (!sideSince) sideSince = Date.now(); else if (Date.now() - sideSince > 350) { sideSince = 0; dance(); } }
      else sideSince = 0;
    });
    try { screen.orientation.addEventListener("change", () => { if (/landscape/.test(screen.orientation.type)) dance(); }); } catch (e) { }

    /* --- 🌙 ouvrir l'appli entre minuit et 5h --- */
    function night(forced) {
      const t = now();
      if (!forced && t.getHours() >= 5) return;
      document.body.classList.add("night");
      openSheet(`<div class="night-box"><div class="night-moon">🌙</div>
        <h2 class="day-title">Il est ${t.getHours()}h${pad2(t.getMinutes())}…</h2>
        <p class="day-sub">Tu devrais dormir, chaton 😴<br>Mais bon… un petit tour avant de dormir, c'est permis.</p>
        <div class="v-actions"><button class="btn btn-gold" id="night-ok">Encore 5 minutes 🙈</button></div></div>`);
      $("#night-ok").addEventListener("click", closeSheet);
      found("night");
    }

    /* --- 🧀 taper « queso » à l'entrée --- */
    function queso() { rain(["🧀"], 45, 1500, { min: 2, max: 3.6, size: [26, 46] }); buzz([20, 20, 20]); }

    // titre : 7 appuis rapides
    $(".brand").addEventListener("click", () => {
      const t = Date.now();
      titleTaps = titleTaps.filter(x => t - x < 3000); titleTaps.push(t);
      if (titleTaps.length >= 7) { titleTaps = []; storm(); }
    });

    function onChip(k) {
      if (k !== "singinou") { chipTaps = []; return; }
      const t = Date.now();
      chipTaps = chipTaps.filter(x => t - x < 3500); chipTaps.push(t);
      if (chipTaps.length >= 5) { chipTaps = []; singe(); }
    }

    function onCard(c, wrap) {
      danceWrap = c.id === "dirty-dancing" || /dirty dancing/i.test(c.title) ? wrap : null;
      if (c.category !== "vic") return;
      let timer = 0, sx = 0, sy = 0;
      const cancel = () => { clearTimeout(timer); timer = 0; };
      wrap.addEventListener("pointerdown", e => { sx = e.clientX; sy = e.clientY; cancel(); timer = setTimeout(() => { timer = 0; paws(); }, 750); });
      wrap.addEventListener("pointermove", e => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) cancel(); });
      wrap.addEventListener("pointerup", cancel);
      wrap.addEventListener("pointercancel", cancel);
      wrap.addEventListener("contextmenu", e => e.preventDefault());
    }

    function onStart() { if (now().getHours() < 5) setTimeout(() => night(), 400); }

    function tick() {
      if (heart) {
        if (heart.forced ? Date.now() > heart.until : !mirrorHour()) heart.stop();
        return;
      }
      if (!appOn()) return;
      const t = now(), h = mirrorHour(t);
      if (h && !busy() && !state.heartSlots[dayKey(t) + "-" + h]) spawnHeart(false);
      if (t.getHours() === 14 && t.getMinutes() === 7 && fwDay !== dayKey(t) && !busy()) { fwDay = dayKey(t); fireworks(); }
    }

    return { QUESO, LIST, found, tick, onStart, onChip, onCard, spawnHeart, fireworks, storm, paws, singe, globe, dance, night, queso };
  })();

  /* ---------------- accès ---------------- */
  let started = false;
  function start(profile) {
    setProfile(profile);
    try { sessionStorage.setItem(SESSION_KEY, profile); } catch (e) { }
    $("#gate").hidden = true;
    $("#app").hidden = false;
    $(".brand").innerHTML = esc(C.title).replace(esc(C.herName), `<em>${esc(C.herName)}</em>`);
    $(".sub").textContent = C.subtitle;
    $("#hugo-pill").hidden = PROFILE !== "hugo";
    currentView = "calendar"; setView("calendar");
    updateInstall();
    Eggs.onStart();
    if (started) return;
    started = true;
    if (TEST) {
      const bar = el(`<div class="test-bar"><button id="t-heart">💗</button><button id="t-reset">↺ reset (test)</button></div>`);
      document.body.appendChild(bar);
      $("#t-reset").addEventListener("click", () => { state = fresh(); save(); render(); });
      $("#t-heart").addEventListener("click", () => Eggs.spawnHeart(true));
      window.EGG = Eggs;
    }
    setInterval(() => { if (!$("#app").hidden && currentView === "calendar" && $("#sheet").hidden && $("#opening").hidden) renderCalendar(); }, 60000);
    setInterval(Eggs.tick, 3000);
  }

  /* mode Hugo : progression séparée */
  $("#hugo-pill").addEventListener("click", () => {
    openSheet(`<h2 class="day-title">🎅 Mode Hugo</h2>
      <p class="day-sub">Ta progression est séparée de celle de ${esc(C.herName)} : tu peux tout tester sans rien gâcher.</p>
      <div class="v-actions" style="flex-direction:column">
        <button class="btn btn-ghost" id="h-reset">↺ Remettre ma progression à zéro</button>
        <button class="btn btn-ghost" id="h-out">🔒 Se déconnecter</button>
      </div>
      <div class="section-label">🥚 Tester les easter eggs</div>
      <div class="v-row">
        <button class="btn btn-ghost small" data-egg="heart">💗 Cœur miroir</button>
        <button class="btn btn-ghost small" data-egg="fireworks">🎆 14h07</button>
        <button class="btn btn-ghost small" data-egg="night">🌙 Mode nuit</button>
        <button class="btn btn-ghost small" data-egg="globe">🔮 Boule à neige</button>
      </div>
      <p class="tilt-tip">Pour modifier les cartes : ouvre l'admin sur ton PC.</p>`);
    $("#h-reset").addEventListener("click", () => { if (!confirm("Remettre ta progression (Hugo) à zéro ?")) return; state = fresh(); save(); closeSheet(); toast("↺", "Mode Hugo", "Progression remise à zéro"); });
    $("#h-out").addEventListener("click", () => { closeSheet(); lock(); });
    $$("[data-egg]", $("#sheet-body")).forEach(b => b.addEventListener("click", () => {
      closeSheet();
      const k = b.dataset.egg;
      setTimeout(() => { if (k === "heart") Eggs.spawnHeart(true); else if (k === "night") Eggs.night(true); else Eggs[k](); }, 300);
    }));
  });

  /* ---------------- installation sur l'écran d'accueil ---------------- */
  let installEvt = null;
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; updateInstall(); });
  window.addEventListener("appinstalled", () => { installEvt = null; updateInstall(); toast("📲", "Installé", "Retrouve L'Avent sur ton écran d'accueil"); });
  function updateInstall() { $$(".install-btn").forEach(b => { b.hidden = isStandalone() || !(installEvt || isIOS); }); }
  $$(".install-btn").forEach(b => b.addEventListener("click", async () => {
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { } installEvt = null; updateInstall(); return; }
    const safari = /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
    openSheet(`<h2 class="day-title">📲 Installer L'Avent</h2>
      <p class="day-sub">Pour l'avoir comme une vraie appli sur ton écran d'accueil :</p>
      <ol class="install-steps">
        ${safari ? "" : "<li>Ouvre cette page dans <b>Safari</b> (si ce n'est pas déjà le cas)</li>"}
        <li>Touche le bouton <b>Partager</b> <span class="ios-share">⬆︎</span> en bas de l'écran</li>
        <li>Fais défiler et choisis <b>« Sur l'écran d'accueil »</b> ➕</li>
        <li>Touche <b>Ajouter</b> en haut à droite</li>
      </ol>
      <p class="tilt-tip">L'icône 🎁 apparaîtra à côté de tes autres applis.</p>`);
  }));
  // hors-ligne uniquement sur le site en ligne (sur l'ordinateur, ça servirait d'anciennes copies)
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => { });
  } else if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => { });
  }

  /* ---------------- accès : une question à chaque ouverture ---------------- */
  const { hashAnswer } = window.AventAuth;
  const G = C.gate || {};
  const QUESTIONS = (G.questions || []).filter(q => q.q && q.h && q.h.length);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  let qIndex = -1;
  function nextQuestion() {
    if (!QUESTIONS.length) return;
    let i = Math.floor(Math.random() * QUESTIONS.length);
    if (QUESTIONS.length > 1 && i === qIndex) i = (i + 1) % QUESTIONS.length;
    qIndex = i;
    $(".gate-q").textContent = QUESTIONS[i].q;
    $("#gate-input").value = "";
    $(".gate-err").hidden = true;
  }
  function showGate() {
    $("#app").hidden = true;
    $("#gate").hidden = false;
    $(".gate-title").textContent = C.title;
    $("#gate-other").hidden = QUESTIONS.length < 2;
    nextQuestion();
    updateInstall();
  }
  function lock() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { }
    $("#sheet").hidden = true; $("#opening").hidden = true; $("#opening").innerHTML = ""; document.body.style.overflow = "";
    showGate();
  }
  $("#gate-other").addEventListener("click", nextQuestion);
  $("#gate-form").addEventListener("submit", e => {
    e.preventDefault();
    askGyro();
    const fail = () => { $(".gate-err").hidden = false; $(".gate-box").animate([{ transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: 300 }); };
    const h = hashAnswer($("#gate-input").value);
    if (!h || !$("#gate-input").value.trim()) return fail();
    if (G.adminHash && h === G.adminHash) {
      if (isLocal) { location.href = "admin.html"; return; }
      toast("🛠️", "Admin", "L'admin s'ouvre sur ton PC · connexion en mode Hugo");
      return start("hugo");
    }
    if (G.hugoHash && h === G.hugoHash) return start("hugo");
    if (h === Eggs.QUESO) { Eggs.queso(); start("pauline"); Eggs.found("queso"); return; }
    const q = QUESTIONS[qIndex];
    if ((q && q.h.includes(h)) || (G.masterHash && h === G.masterHash)) return start("pauline");
    fail();
  });

  // reverrouiller quand l'appli revient après plus d'une minute en arrière-plan
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!TEST && QUESTIONS.length && hiddenAt && Date.now() - hiddenAt > 60000 && !$("#app").hidden) lock();
    hiddenAt = 0;
  });

  let session = null;
  try { session = sessionStorage.getItem(SESSION_KEY); } catch (e) { }
  if (TEST) start(session === "hugo" ? "hugo" : "pauline");
  else if (!QUESTIONS.length) start("pauline");
  else if (session === "pauline" || session === "hugo") start(session);
  else showGate();
})();
