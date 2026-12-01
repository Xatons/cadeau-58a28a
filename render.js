/* Rendu des cartes — partagé entre le site et la page admin. */
window.CardRender = (() => {
  const RAR = {
    commune:     { label: "Commune", rank: 0, sym: "●" },
    rare:        { label: "Rare", rank: 1, sym: "◆" },
    epique:      { label: "Épique", rank: 2, sym: "★" },
    legendaire:  { label: "Légendaire", rank: 3, sym: "★★" },
    chromatique: { label: "Légendaire chromatique", rank: 4, sym: "✦" },
    mythique:    { label: "Mythique", rank: 5, sym: "♛" }
  };
  Object.entries(RAR).forEach(([k, r]) => { r.color = "var(--r-" + k + ")"; });

  const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const pad = n => String(n || 0).padStart(3, "0");

  // recadrage : crop = { x: 0-100, y: 0-100, zoom: 1-3 }
  function imgStyle(c) {
    const cr = c.crop || {};
    const x = cr.x ?? 50, y = cr.y ?? 35, z = cr.zoom ?? 1;
    return `object-position:${x}% ${y}%;transform-origin:${x}% ${y}%;transform:scale(${z})`;
  }

  // nombre d'émojis (pour réduire la taille quand il y en a plusieurs)
  const emojiCount = s => {
    if (!s) return 1;
    try { return [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(s)].length; }
    catch (e) { return s.length > 2 ? 2 : 1; }
  };

  function cardHTML(c, opts = {}) {
    const cats = window.CATEGORIES || {};
    const cat = cats[c.category] || { label: c.category || "", icon: "✨" };
    const r = RAR[c.rarity] || RAR.commune;
    const full = r.rank >= 3 && !!c.img;
    // miniatures : petite version de la photo (photos/thumbs/…), la grande en secours
    const thumb = opts.mini && c.img && /^photos\/[^/]+\.jpe?g$/i.test(c.img) ? c.img.replace(/^photos\//, "photos/thumbs/") : "";
    const art = c.img
      ? `<img src="${esc(thumb || c.img)}" alt="" draggable="false" decoding="async"${opts.mini ? ' loading="lazy"' : ""}${thumb ? ` onerror="this.onerror=null;this.src='${esc(c.img)}'"` : ""} style="${imgStyle(c)}">`
      : `<div class="c-emoji${emojiCount(c.emoji) > 1 ? " multi" : ""}">${esc(c.emoji || "🎁")}</div>`;
    const artBg = !c.img && c.bg ? ` style="background:${esc(c.bg)}"` : "";
    const stats = (c.stats || []).filter(s => s && s[0]).slice(0, 3).map(([k, v]) =>
      `<div class="c-stat"><span class="c-ico">${esc(cat.icon)}</span><span class="c-sname">${esc(k)}</span><span class="c-sval">${esc(v)}</span></div>`).join("");
    const info = [c.place ? "📍 " + c.place : "", c.date].filter(Boolean).map(esc).join(" · ");
    const num = pad(c.num) + (opts.total ? "/" + pad(opts.total) : "");
    return `<div class="card r-${esc(c.rarity)} t-${esc(c.category)}${full ? " full" : ""}${opts.mini ? " mini" : ""}" data-id="${esc(c.id)}"><div class="card-in">
      <div class="card-frame">
        ${full ? `<div class="c-bg">${art}</div>` : ""}
        <div class="c-head"><span class="c-type">${esc(cat.icon)}</span><span class="c-title">${esc(c.title)}</span><span class="c-rsym">${r.sym}</span></div>
        ${full ? `<div class="c-spacer"></div>` : `<div class="c-art${artBg ? " illus" : ""}"${artBg}>${art}<div class="art-holo"></div></div>`}
        <div class="c-info">${info || "&nbsp;"}</div>
        <div class="c-stats">${stats}</div>
        <div class="c-flavor">${esc(c.anecdote || "")}</div>
        <div class="c-foot"><span>${esc(cat.label)}</span><span>${num} ${r.sym}</span></div>
      </div>
      <div class="shine"></div><div class="sparkle"></div><div class="glare"></div>
    </div></div>`;
  }

  return { RAR, esc, imgStyle, cardHTML };
})();
