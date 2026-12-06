/* Exécuté par GitHub (workflow "Publier") : prépare le site à mettre en ligne dans <dossier>.
   - copie le site public (sans .git, .github ni le coffre)
   - déchiffre les jours du coffre déjà arrivés (heure de Paris) et les ajoute aux données
   Usage : node .github/scripts/deverrouiller.js _site
   Variables : VAULT_KEY (clé du coffre, secret GitHub), FORCE_DAY (tests uniquement) */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const zlib = require("zlib");
const crypto = require("crypto");

const repo = path.join(__dirname, "..", "..");
const out = path.resolve(process.argv[2] || "_site");
const SKIP = new Set([".git", ".github", "vault"]);

// 1) copie du site public
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(repo)) {
  if (SKIP.has(f) || path.join(repo, f) === out) continue;
  fs.cpSync(path.join(repo, f), path.join(out, f), { recursive: true });
}

// 2) données actuelles
const dataFile = path.join(out, "data", "cards.js");
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dataFile, "utf8"), ctx);
const { CONFIG, CATEGORIES, CARDS, DAYS } = ctx.window;

// 3) jour à atteindre : le jour J est mis en ligne dès J-1 à 23h30 (heure de Paris),
//    le site garde de toute façon la case fermée jusqu'à minuit pile.
function targetDay() {
  if (process.env.FORCE_DAY) return parseInt(process.env.FORCE_DAY, 10);
  const t = new Date(Date.now() + 30 * 60 * 1000);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris", year: "numeric", month: "numeric", day: "numeric"
  }).formatToParts(t).map(x => [x.type, x.value]));
  const y = +p.year, m = +p.month, d = +p.day;
  if (y > CONFIG.year || (y === CONFIG.year && m === 12 && d >= 24)) return 24;
  if (y === CONFIG.year && m === 12) return d;
  return 0;
}
const target = targetDay();

// 4) déchiffrement des jours arrivés
const vaultDir = path.join(repo, "vault");
const pending = fs.existsSync(vaultDir) ? fs.readdirSync(vaultDir)
  .map(f => /^jour-(\d+)\.bin$/.exec(f)).filter(Boolean)
  .map(m => +m[1]).filter(d => d <= target && !DAYS[d]).sort((a, b) => a - b) : [];

if (pending.length) {
  if (!process.env.VAULT_KEY) { console.error("Clé du coffre (VAULT_KEY) absente : impossible d'ouvrir les jours " + pending.join(", ")); process.exit(1); }
  const key = Buffer.from(process.env.VAULT_KEY.trim(), "base64");
  const byId = new Map(CARDS.map(c => [c.id, c]));
  for (const d of pending) {
    const buf = fs.readFileSync(path.join(vaultDir, "jour-" + String(d).padStart(2, "0") + ".bin"));
    const dec = crypto.createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
    dec.setAuthTag(buf.subarray(12, 28));
    const bundle = JSON.parse(zlib.gunzipSync(Buffer.concat([dec.update(buf.subarray(28)), dec.final()])).toString("utf8"));
    for (const c of bundle.cards) if (!byId.has(c.id)) byId.set(c.id, c);
    DAYS[d] = bundle.day;
    for (const [rel, b64] of Object.entries(bundle.files)) {
      const dest = path.join(out, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(b64, "base64"));
    }
  }
  const cards = [...byId.values()].sort((a, b) => a.num - b.num);
  const last = Math.max(...Object.keys(DAYS).map(Number));
  const txt = "/* généré par tools/build.js : jours 1 à " + last + " */\n" +
    "window.CONFIG = " + JSON.stringify(CONFIG, null, 1) + ";\n" +
    "window.CATEGORIES = " + JSON.stringify(CATEGORIES, null, 1) + ";\n" +
    "window.CARDS = " + JSON.stringify(cards, null, 1) + ";\n" +
    "window.DAYS = " + JSON.stringify(DAYS, null, 1) + ";\n";
  fs.writeFileSync(dataFile, txt);
}
console.log("Jour visé : " + target + " | jours en ligne : " + Object.keys(DAYS).join(", ") +
  (pending.length ? " | ouverts depuis le coffre : " + pending.join(", ") : ""));
