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
  const fresh = () => ({ opened: {}, owned: {}, quiz: {}, quizFirst: {}, quizMiss: {}, onTime: {}, ach: {}, achSeen: {}, used: {}, claims: {} });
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
    { id: "all", icon: "👑", title: "Collection complète", desc: "Obtenir toutes les cartes… une surprise t'attend", check: () => uniqueOwned() >= TOTAL(), prog: () => [uniqueOwned(), TOTAL()], card: "secret" }
  ];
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

  function packHTML(d, name, count) {
    const flakes = [[8, 30], [84, 26], [14, 70], [80, 66], [50, 84], [26, 44], [72, 46]]
      .map(([x, y], i) => `<i style="left:${x}%;top:${y}%">${i % 2 ? "❄" : "✦"}</i>`).join("");
    return `<div class="pack-wrap"><div class="pack"><div class="pack-skin">
        <div class="pack-edge l"></div><div class="pack-edge r"></div>
        <div class="pack-snow">${flakes}</div>
        <div class="pack-logo"><small>L'AVENT DE</small><b>${esc(C.herName)}</b></div>
        <div class="pack-emblem"><div><span>JOUR</span><b>${d}</b></div></div>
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

  function showCard(id, isReward) {
    const c = BY_ID[id]; if (!c) return;
    const r = RAR[c.rarity];
    openSheet(`${isReward ? `<h2 class="day-title" style="text-align:center">🗝️ Récompense secrète</h2>` : ""}
      <div class="detail-card tiltable">${cardHTML(c)}</div>
      <p class="tilt-tip">Incline ton téléphone ou bouge la carte du doigt ✨</p>
      <div class="detail-info">
        <span class="detail-rarity" style="color:${r.color}">${r.label}</span>
        <h2 class="day-title" style="font-size:24px">${esc(c.title)}</h2>
        ${c.anecdote ? `<p class="detail-anec">${esc(c.anecdote)}</p>` : ""}
        <p class="detail-meta">${[c.date, c.place].filter(Boolean).map(esc).join(" · ")}${state.owned[id] > 1 ? " · possédée ×" + state.owned[id] : ""}</p>
      </div>`);
    bindTilt($(".detail-card"));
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

  async function openBooster(d, i) {
    const b = DAYS[d].boosters[i];
    const cards = b.cards.map(id => BY_ID[id]).filter(Boolean).sort((a, z) => RAR[a.rarity].rank - RAR[z.rarity].rank);
    const isNew = {};
    cards.forEach(c => { isNew[c.id] = !state.owned[c.id]; });

    // précharger les photos pendant qu'elle découpe le paquet (évite les saccades au retournement)
    cards.forEach(c => { if (c.img) { const im = new Image(); im.decoding = "async"; im.src = c.img; if (im.decode) im.decode().catch(() => { }); } });

    $("#sheet").hidden = true;
    const ov = $("#opening");
    const pack = packHTML(d, b.name, cards.length);
    // la pile : la première carte à révéler est au-dessus, cartes bien droites
    const stackHTML = cards.map((c, k) => `<div class="sc" data-k="${k}" style="z-index:${100 - k};transform:translateY(${Math.min(k, 3) * 4}px)">
        <div class="flipper"><div class="face-back"><div class="card-back${RAR[c.rarity].rank >= 3 ? " hint-high" : ""}"><div class="cb-logo"><i>🎄</i>L'Avent</div></div></div>
        <div class="face-front tiltable">${cardHTML(c)}</div></div></div>`).join("");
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
    $(".op-close", ov).addEventListener("click", () => closeOpening(d));

    const packEl = $(".op-pack", ov), hint = $(".op-hint", ov), stack = $(".stack", ov);
    await sliceOpen(packEl, hint);

    // on enregistre tout de suite (si elle ferme en plein milieu, rien n'est perdu)
    state.opened[bid(d, i)] = Date.now();
    if (isToday(d)) state.onTime[d] = true;
    cards.forEach(c => { state.owned[c.id] = (state.owned[c.id] || 0) + 1; });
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
        sc.style.setProperty("--charge", rank === 4 ? "rgba(255,122,217,.95)" : rank === 5 ? "rgba(255,59,92,.95)" : "rgba(240,183,64,.95)");
        sc.classList.add("charging"); buzz([40, 40, 40, 40, 40]);
        await wait(rank >= 4 ? 1400 : 1000);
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
      `<div style="animation-delay:${n * 90}ms">${cardHTML(c, { mini: true })}${isNew[c.id] ? '<span class="new-badge">NEW</span>' : ""}</div>`).join("")}</div>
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
    buzz([80, 50, 160]);
  }

  /* ---------------- collection ---------------- */
  let filter = "all";
  function renderCollection() {
    const owned = uniqueOwned(), total = TOTAL();
    $("#coll-count").innerHTML = `${owned} / ${total} cartes<div class="coll-bar"><i style="width:${(owned / total * 100).toFixed(1)}%"></i></div>`;
    $("#rar-summary").innerHTML = Object.entries(RAR).map(([k, r]) => {
      const n = CARDS.filter(c => c.rarity === k && state.owned[c.id]).length;
      return n ? `<span class="rar-chip" style="color:${r.color}">${r.sym} ${r.label} × ${n}</span>` : "";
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
      const p = a.prog && !done ? a.prog() : null;
      const r = rewardOf(a);
      const row = el(`<div class="ach${done ? " done" : ""}"><div class="ic">${secret ? "❔" : a.icon}</div><div class="ach-body">
        <h3>${secret ? "Succès secret" : esc(a.title)}</h3><p>${secret ? "Continue à ouvrir des boosters…" : esc(a.desc)}</p>
        ${p ? `<div class="prog">${p[0]} / ${p[1]}</div>` : ""}
        ${r ? (done ? `<div class="ach-reward won">🎟️ ${esc(r.title)} · voir le bon</div>` : `<div class="ach-reward">🎁 Récompense mystère</div>`) : ""}
      </div></div>`);
      if (done && r) { row.classList.add("clickable"); row.addEventListener("click", () => showVouchers([a], false)); }
      box.appendChild(row);
    });
  }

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
    if (started) return;
    started = true;
    if (TEST) {
      const bar = el(`<div class="test-bar"><button id="t-reset">↺ reset (test)</button></div>`);
      document.body.appendChild(bar);
      $("#t-reset").addEventListener("click", () => { state = fresh(); save(); render(); });
    }
    setInterval(() => { if (!$("#app").hidden && currentView === "calendar" && $("#sheet").hidden && $("#opening").hidden) renderCalendar(); }, 60000);
  }

  /* mode Hugo : progression séparée */
  $("#hugo-pill").addEventListener("click", () => {
    openSheet(`<h2 class="day-title">🎅 Mode Hugo</h2>
      <p class="day-sub">Ta progression est séparée de celle de ${esc(C.herName)} : tu peux tout tester sans rien gâcher.</p>
      <div class="v-actions" style="flex-direction:column">
        <button class="btn btn-ghost" id="h-reset">↺ Remettre ma progression à zéro</button>
        <button class="btn btn-ghost" id="h-out">🔒 Se déconnecter</button>
      </div>
      <p class="tilt-tip">Pour modifier les cartes : ouvre l'admin sur ton PC.</p>`);
    $("#h-reset").addEventListener("click", () => { if (!confirm("Remettre ta progression (Hugo) à zéro ?")) return; state = fresh(); save(); closeSheet(); toast("↺", "Mode Hugo", "Progression remise à zéro"); });
    $("#h-out").addEventListener("click", () => { closeSheet(); lock(); });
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
  if ("serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))) {
    navigator.serviceWorker.register("sw.js").catch(() => { });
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
