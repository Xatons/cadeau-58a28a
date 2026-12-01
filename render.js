/* Rendu des cartes — partagé entre le site et la page admin. */
window.CardRender = (() => {
  const RAR = {
    commune:     { label: "Commune", rank: 0, sym: "●" },
    rare:        { label: "Rare", rank: 1, sym: "◆" },
    epique:      { label: "Épique", rank: 2, sym: "★" },
    legendaire:  { label: "Légendaire", rank: 3, sym: "★★" },
    chromatique: { label: "Légendaire chromatique", rank: 4, sym: "✦" },
    supreme:     { label: "Vic Suprême", rank: 4.5, sym: "🐾" },
    mythique:    { label: "Mythique", rank: 5, sym: "♛" }
  };
  Object.entries(RAR).forEach(([k, r]) => { r.color = "var(--r-" + k + ")"; });

  const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const pad = n => String(n || 0).padStart(3, "0");

  // recadrage : crop = { x: 0-100, y: 0-100, zoom: 1-3 }
  // version miroir : mirrorCrop (facultatif) est exprimé tel qu'on le voit sur la carte retournée,
  // sinon la version miroir reprend simplement le recadrage normal (retourné).
  function imgStyle(c, mirror) {
    const mc = mirror && c.mirrorCrop;
    const cr = mc || c.crop || {};
    const x = mc ? 100 - (mc.x ?? 50) : cr.x ?? 50, y = cr.y ?? 35, z = cr.zoom ?? 1;
    return `object-position:${x}% ${y}%;transform-origin:${x}% ${y}%;transform:scale(${z})`;
  }

  // rotation (crop.rot, en degrés, telle qu'on la voit sur la carte) :
  // la photo tourne autour du centre et grossit juste assez pour ne laisser aucun coin vide
  function rotOf(c, mirror) {
    const mc = mirror && c.mirrorCrop;
    const r = +((mc || c.crop || {}).rot) || 0;
    return mc ? -r : r;
  }
  function rotStyle(c, mirror, aspect) {
    const r = rotOf(c, mirror); if (!r) return "";
    const t = Math.abs(r) * Math.PI / 180, a = Math.max(aspect, 1 / aspect);
    const s = Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)) * a;
    return `transform:rotate(${r}deg) scale(${s.toFixed(3)})`;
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
    const imgTag = c.img ? `<img src="${esc(thumb || c.img)}" alt="" draggable="false" decoding="async"${opts.mini ? ' loading="lazy"' : ""}${thumb ? ` onerror="this.onerror=null;this.src='${esc(c.img)}'"` : ""} style="${imgStyle(c, opts.mirror)}">` : "";
    // proportions approximatives de la zone photo (pleine carte / miniature / carte normale)
    const rot = c.img ? rotStyle(c, opts.mirror, full ? 0.7 : opts.mini ? 0.85 : 4 / 3.05) : "";
    const art = c.img
      ? (rot ? `<div class="c-rot" style="${rot}">${imgTag}</div>` : imgTag)
      : `<div class="c-emoji${emojiCount(c.emoji) > 1 ? " multi" : ""}">${esc(c.emoji || "🎁")}</div>`;
    const artBg = !c.img && c.bg ? ` style="background:${esc(c.bg)}"` : "";
    const stats = (c.stats || []).filter(s => s && s[0]).slice(0, 3).map(([k, v]) =>
      `<div class="c-stat"><span class="c-ico">${esc(cat.icon)}</span><span class="c-sname">${esc(k)}</span><span class="c-sval">${esc(v)}</span></div>`).join("");
    const info = [c.place ? "📍 " + c.place : "", c.date].filter(Boolean).map(esc).join(" · ");
    const num = pad(c.num) + (opts.total ? "/" + pad(opts.total) : "");
    return `<div class="card r-${esc(c.rarity)} t-${esc(c.category)}${full ? " full" : ""}${opts.mini ? " mini" : ""}${opts.mirror ? " mirror" : ""}" data-id="${esc(c.id)}"><div class="card-in">
      <div class="card-frame">
        ${full ? `<div class="c-bg">${art}${c.rarity === "supreme" ? `<div class="sup-stars"></div><div class="sup-paws"></div>` : ""}</div>` : ""}
        <div class="c-head"><span class="c-type">${esc(cat.icon)}</span><span class="c-title">${esc(c.title)}</span><span class="c-rsym">${r.sym}</span></div>
        ${full ? `<div class="c-spacer"></div>` : `<div class="c-art${artBg ? " illus" : ""}"${artBg}>${art}<div class="art-holo"></div></div>`}
        <div class="c-info">${info || "&nbsp;"}</div>
        <div class="c-stats">${stats}</div>
        <div class="c-flavor">${esc(c.anecdote || "")}</div>
        <div class="c-foot"><span>${esc(cat.label)}</span><span>${num} ${r.sym}</span></div>
      </div>
      <div class="shine"></div><div class="sparkle"></div><div class="glare"></div>
      ${opts.mirror ? `<div class="mirror-tag">💗 Miroir</div>` : ""}
    </div></div>`;
  }

  return { RAR, esc, imgStyle, rotOf, cardHTML };
})();
