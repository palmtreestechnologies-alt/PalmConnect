// Builds the guest login page (and the "you are connected" page) for a business.
// Pure functions with no imports, so the same code runs in the edge function (real MikroTik pages) and in the dashboard (live preview).

export type PortalTemplate = "monochrome" | "palm-hero" | "voucher-first" | "midnight";
export const PORTAL_TEMPLATES: { id: PortalTemplate; name: string; desc: string }[] = [
  { id: "monochrome", name: "Clean", desc: "White card, your logo and colour. Works for any business." },
  { id: "palm-hero", name: "Hero", desc: "Full-screen gradient of your brand colour. Good for hotels and lodges." },
  { id: "voucher-first", name: "Code", desc: "Large code fields under a colour band. Best when guests type a printed code." },
  { id: "midnight", name: "Midnight", desc: "Dark screen that is easy on the eyes at night. Good for bars and lounges." },
];

export interface PortalBiz {
  name: string;
  logo: string | null; // https URL or data: URI
  color: string; // #rrggbb
  welcome: string | null;
  terms: string | null;
  redirect: string | null;
  template: string;
  language: string;
  supportPhone: string | null;
}

type L = {
  headline: string; sub: string; user: string; pass: string; cta: string; show: string; hide: string;
  terms: string; accept: string; help: string; ok: string; okSub: string;
  online: string; left: string; down: string; up: string; logout: string; guest: string;
};
const LABELS: Record<string, L> = {
  en: { headline: "Welcome", sub: "Enter the login you were given to get online.", user: "Username", pass: "Password", cta: "Connect", show: "Show", hide: "Hide", terms: "Terms and conditions", accept: "By connecting you accept these terms.", help: "Need help? Call", ok: "You are connected", okSub: "Enjoy the Wi-Fi.", online: "Online for", left: "Time left", down: "Downloaded", up: "Uploaded", logout: "Disconnect", guest: "Guest" },
  sw: { headline: "Karibu", sub: "Weka jina na nenosiri ulilopewa ili kuunganishwa.", user: "Jina la mtumiaji", pass: "Nenosiri", cta: "Unganisha", show: "Onyesha", hide: "Ficha", terms: "Masharti na vigezo", accept: "Kwa kuunganisha unakubali masharti haya.", help: "Unahitaji msaada? Piga", ok: "Umeunganishwa", okSub: "Furahia Wi-Fi.", online: "Muda mtandaoni", left: "Muda uliobaki", down: "Zilizopakuliwa", up: "Zilizopakiwa", logout: "Kata muunganisho", guest: "Mgeni" },
  fr: { headline: "Bienvenue", sub: "Saisissez l'identifiant qui vous a été remis pour vous connecter.", user: "Identifiant", pass: "Mot de passe", cta: "Se connecter", show: "Afficher", hide: "Masquer", terms: "Conditions d'utilisation", accept: "En vous connectant, vous acceptez ces conditions.", help: "Besoin d'aide ? Appelez", ok: "Vous êtes connecté", okSub: "Profitez du Wi-Fi.", online: "En ligne depuis", left: "Temps restant", down: "Reçu", up: "Envoyé", logout: "Se déconnecter", guest: "Invité" },
};

/** Escape for HTML. Also hides "$(" so RouterOS never reads guest-facing text as one of its own variables. */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/\$\(/g, () => "&#36;(");

const hex = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : "#061650");
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (v: number[]) => "#" + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
/** Mix a colour toward black (f<0) or white (f>0). */
const mix = (h: string, f: number) => toHex(rgb(h).map((x) => (f < 0 ? x * (1 + f) : x + (255 - x) * f)));
const lum = (h: string) => { const [r, g, b] = rgb(h).map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const onColor = (h: string) => (lum(h) > 0.42 ? "#111827" : "#ffffff");

const safeRedirect = (u: string | null) => {
  const t = (u ?? "").trim();
  if (!t || t.length > 300) return null;
  try { const p = new URL(t); return p.protocol === "https:" || p.protocol === "http:" ? p.toString() : null; } catch { return null; }
};
const safeLogo = (u: string | null) => (u && (/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(u) || /^https:\/\/[^\s"'<>]+$/.test(u)) ? u : null);

const initial = (name: string) => (name.trim()[0] ?? "W").toUpperCase();

function css(t: string, c: string): string {
  const on = onColor(c);
  const base = `
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%;line-height:1.45}
.wrap{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;padding:20px 18px}
.brand{display:flex;align-items:center;gap:10px;font-weight:650;font-size:15px}
.logo{height:40px;width:40px;border-radius:10px;object-fit:contain;flex:none}
.mark{height:40px;width:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;flex:none;background:var(--c);color:var(--on)}
h1{font-size:24px;line-height:1.2;margin:0 0 6px;font-weight:700;letter-spacing:-.01em}
.sub{margin:0 0 18px;font-size:14px;opacity:.72}
label{display:block;font-size:12px;font-weight:600;margin:0 0 6px;letter-spacing:.02em}
.field{margin-bottom:14px;position:relative}
input[type=text],input[type=password]{width:100%;height:48px;border-radius:10px;border:1.5px solid var(--line);background:var(--field);color:inherit;font:inherit;font-size:16px;padding:0 14px;outline:none}
input:focus{border-color:var(--c);box-shadow:0 0 0 3px var(--ring)}
.pw input{padding-right:70px}
.tog{position:absolute;right:6px;bottom:6px;height:36px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:inherit;opacity:.7;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.btn{width:100%;height:50px;border:0;border-radius:12px;background:var(--c);color:var(--on);font:inherit;font-size:16px;font-weight:650;cursor:pointer}
.btn:active{filter:brightness(.92)}
.err{margin:0 0 14px;padding:10px 12px;border-radius:10px;background:#fee2e2;color:#991b1b;font-size:14px}
details{margin-top:16px;font-size:12px}summary{cursor:pointer;opacity:.75;font-weight:600}
.terms{margin:8px 0 0;max-height:140px;overflow:auto;opacity:.75;white-space:pre-line}
.foot{margin-top:auto;padding-top:18px;text-align:center;font-size:12px;opacity:.65}
.foot p{margin:2px 0}
.stat{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:18px 0}
.stat div{padding:12px;border-radius:12px;background:var(--field);border:1px solid var(--line)}
.stat b{display:block;font-size:11px;font-weight:600;opacity:.65;margin-bottom:2px;text-transform:uppercase;letter-spacing:.04em}
.stat span{font-size:15px;font-weight:650}
.tick{height:56px;width:56px;border-radius:50%;background:var(--c);color:var(--on);display:flex;align-items:center;justify-content:center;font-size:28px;margin:0 0 14px}
.btn.alt{background:transparent;color:inherit;border:1.5px solid var(--line)}
`;
  const vars = (bg: string, fg: string, card: string, line: string, field: string) =>
    `:root{--c:${c};--on:${on};--ring:${c}33;--line:${line};--field:${field}}body{background:${bg};color:${fg}}.card{background:${card}}`;
  switch (t) {
    case "palm-hero":
      return base + vars(`linear-gradient(160deg,${mix(c, -0.78)} 0%,${mix(c, -0.45)} 55%,${c} 130%)`, "#fff", "rgba(255,255,255,.12)", "rgba(255,255,255,.28)", "rgba(0,0,0,.28)") +
        `body{background-attachment:fixed}.wrap{justify-content:space-between}.card{margin-top:auto;padding:22px 18px;border-radius:20px;border:1px solid rgba(255,255,255,.2);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.card input{color:#fff}.card .sub{opacity:.85}.btn{background:#fff;color:${mix(c, -0.55)}}.tog{color:#fff}h1{font-size:30px}.brand{color:#fff}.mark{background:rgba(255,255,255,.18);color:#fff}.logo{background:rgba(255,255,255,.14);padding:4px}.err{background:rgba(254,226,226,.95)}.stat div{background:rgba(0,0,0,.25)}.btn.alt{background:transparent;color:#fff}input:focus{border-color:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.25)}.tick{background:#fff;color:${mix(c, -0.55)}}`;
    case "voucher-first":
      return base + vars("#f6f7f9", "#111827", "#ffffff", "#d7dbe2", "#ffffff") +
        `.wrap{padding:0}.brand{background:var(--c);color:var(--on);padding:22px 18px;justify-content:center;flex-direction:column;text-align:center;gap:8px}.mark{background:rgba(255,255,255,.2);color:var(--on)}.logo{background:rgba(255,255,255,.2);padding:4px}
.tick{margin:0 auto 14px}.card{margin:-14px 14px 0;padding:22px 18px;border-radius:16px;box-shadow:0 8px 24px rgba(15,23,42,.1);text-align:center}.card h1{font-size:22px}
.card input[type=text],.card input[type=password]{height:58px;font-size:22px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.08em;border-style:dashed}.card label{text-align:center}.pw input{padding-right:14px}.tog{display:none}
.foot{padding:18px}.err{text-align:left}details{text-align:left}`;
    case "midnight":
      return base + vars("#0b0f1a", "#e8ecf4", "#131a2a", "#2a3550", "#0b0f1a") +
        `.wrap{justify-content:center;max-width:460px;margin:0 auto;width:100%}.card{margin:22px 0 0;padding:22px 18px;border-radius:18px;border:1px solid var(--line)}.foot{margin-top:22px}.err{background:#3b1217;color:#fecaca}.btn.alt{color:#e8ecf4}.mark{box-shadow:0 0 24px ${c}66}`;
    default:
      return base + vars("#f3f5f9", "#0f172a", "#ffffff", "#d7dbe2", "#ffffff") +
        `.wrap{justify-content:center;max-width:460px;margin:0 auto;width:100%}.card{margin:22px 0 0;padding:24px 20px;border-radius:18px;box-shadow:0 10px 30px rgba(15,23,42,.08);border:1px solid #e6e9ef}.foot{margin-top:22px}`;
  }
}

function shell(b: PortalBiz, body: string, head = ""): string {
  const c = hex(b.color);
  const lang = LABELS[b.language] ? b.language : "en";
  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="${c}"><meta http-equiv="Cache-Control" content="no-cache"><title>${esc(b.name)} Wi-Fi</title>${head}<style>${css(b.template, c)}</style></head><body><main class="wrap">${body}</main></body></html>`;
}

function brandBlock(b: PortalBiz): string {
  const logo = safeLogo(b.logo);
  return `<header class="brand">${logo ? `<img class="logo" src="${logo}" alt="">` : `<div class="mark" aria-hidden="true">${esc(initial(b.name))}</div>`}<span>${esc(b.name)}</span></header>`;
}

function footBlock(b: PortalBiz, t: L): string {
  const phone = (b.supportPhone ?? "").replace(/[^0-9+ ]/g, "").trim();
  return phone ? `<footer class="foot"><p>${esc(t.help)} <a href="tel:${phone.replace(/ /g, "")}" style="color:inherit">${esc(phone)}</a></p></footer>` : `<footer class="foot"></footer>`;
}

/** The login page. mode "router" keeps the MikroTik variables; mode "preview" is plain HTML for the dashboard. */
export function buildLoginHtml(b: PortalBiz, mode: "router" | "preview", opts: { error?: string } = {}): string {
  const t = LABELS[b.language] ?? LABELS.en;
  const router = mode === "router";
  const headline = (b.welcome ?? "").trim() || `${t.headline}, ${b.name}`;
  const dst = safeRedirect(b.redirect);
  const terms = (b.terms ?? "").trim();
  const action = router ? "$(link-login-only)" : "#";
  const dstValue = dst ? esc(dst) : router ? "$(link-orig)" : "";
  const error = router ? `$(if error)<p class="err" role="alert">$(error)</p>$(endif)` : opts.error ? `<p class="err" role="alert">${esc(opts.error)}</p>` : "";
  const chapHead = router ? `$(if chap-id)<script src="/md5.js"></script>$(endif)` : "";
  const chapForm = router
    ? `$(if chap-id)<form name="sendin" action="$(link-login-only)" method="post" style="display:none"><input type="hidden" name="username"><input type="hidden" name="password"><input type="hidden" name="dst" value="${dstValue}"><input type="hidden" name="popup" value="true"></form>
<script>function doLogin(){var f=document.login,s=document.sendin;s.username.value=f.username.value.trim();s.password.value=hexMD5('$(chap-id)'+f.password.value+'$(chap-challenge)');s.submit();return false}</script>$(endif)`
    : "";
  const submit = router ? `$(if chap-id) onsubmit="return doLogin()"$(endif)` : ` onsubmit="return false"`;
  const body = `${brandBlock(b)}
<section class="card"><h1>${esc(headline)}</h1><p class="sub">${esc(t.sub)}</p>${error}${chapForm}
<form name="login" action="${action}" method="post"${submit}>
<input type="hidden" name="dst" value="${dstValue}"><input type="hidden" name="popup" value="true">
<div class="field"><label for="u">${esc(t.user)}</label><input id="u" name="username" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></div>
<div class="field pw"><label for="p">${esc(t.pass)}</label><input id="p" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required><button class="tog" type="button" aria-controls="p" onclick="var p=document.getElementById('p'),s=p.type==='password';p.type=s?'text':'password';this.textContent=s?'${esc(t.hide)}':'${esc(t.show)}'">${esc(t.show)}</button></div>
<button class="btn" type="submit">${esc(t.cta)}</button></form>
${terms ? `<details><summary>${esc(t.terms)}</summary><p class="terms">${esc(terms)}</p><p class="terms">${esc(t.accept)}</p></details>` : ""}</section>
${footBlock(b, t)}`;
  return shell(b, body, chapHead);
}

/** The page guests see once online, with a disconnect button. */
export function buildStatusHtml(b: PortalBiz, mode: "router" | "preview"): string {
  const t = LABELS[b.language] ?? LABELS.en;
  const router = mode === "router";
  const v = (name: string, sample: string) => (router ? `$(${name})` : sample);
  const refresh = router ? `$(if refresh-timeout)<meta http-equiv="refresh" content="$(refresh-timeout-secs)">$(endif)` : "";
  const left = router ? `$(if session-time-left)<div><b>${esc(t.left)}</b><span>$(session-time-left)</span></div>$(endif)` : `<div><b>${esc(t.left)}</b><span>1d 4h</span></div>`;
  const body = `${brandBlock(b)}
<section class="card"><div class="tick" aria-hidden="true">✓</div><h1>${esc(t.ok)}</h1><p class="sub">${esc(t.okSub)} ${router ? "$(username)" : esc(t.guest)}</p>
<div class="stat"><div><b>${esc(t.online)}</b><span>${v("uptime", "12m")}</span></div>${left}<div><b>${esc(t.down)}</b><span>${v("bytes-out-nice", "38 MiB")}</span></div><div><b>${esc(t.up)}</b><span>${v("bytes-in-nice", "4 MiB")}</span></div></div>
<form action="${router ? "$(link-logout)" : "#"}" method="post"${router ? "" : ' onsubmit="return false"'}><button class="btn alt" type="submit">${esc(t.logout)}</button></form></section>
${footBlock(b, t)}`;
  return shell(b, body, refresh);
}
