// The Crooked Nook — Laingsburg MI · websites lane demo host (t_3d088cd3, BUILT-2026-11-26)
// Static file server + contact-form relay to the shop inbox via Brevo HTTP API over 443
// (all SMTP is dead from Railway egress; Gmail 587/465 and Brevo SMTP time out).
// Funnel: every request logs OPEN; any request whose URL carries utm_ logs CLICK.
// Demo host: sends X-Robots-Tag: noindex,nofollow on every response.
const http = require("http");
const { readFileSync, existsSync } = require("fs");
const { join, extname, normalize } = require("path");

const ROOT = join(__dirname, "public");
const PORT = process.env.PORT || 8080;
const ORIGIN = "https://crooked-nook-demo.up.railway.app";
const NO_ROBOTS = "noindex, nofollow";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".gif": "image/gif",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".ico": "image/x-icon",
};

const PAGES = { "/": "index.html", "/shop": "shop.html", "/books-and-authors": "books-and-authors.html", "/gifts-and-stuffies": "gifts-and-stuffies.html", "/events": "events.html", "/contact": "contact.html", "/privacy": "privacy.html", "/404": "404.html", "/thanks": "thanks.html" };

function readBody(req, limit, then) {
  let size = 0; const chunks = [];
  req.on("data", (c) => { size += c.length; if (size > limit) { req.destroy(); return; } chunks.push(c); });
  req.on("end", () => then(Buffer.concat(chunks).toString("utf8")));
}

function funnelTags(url, req, ua) {
  // OPEN on every request; CLICK whenever the URL carries utm_ params.
  const q = url.searchParams;
  const t = (k) => (q.get(k) || "").replace(/[^\w.-]/g, "").slice(0, 96);
  const utm = ["utm_source", "utm_medium", "utm_content", "utm_term", "utm_campaign"].map((k) => q.get(k)).filter(Boolean);
  if (utm.length) console.log("CLICK " + "crooked-nook" + " " + JSON.stringify({ c: t("utm_content").slice(0, 120), path: url.pathname.slice(0, 100), ip: req.ip, ua: ua.slice(0, 60), ts: new Date().toISOString() }));
  const tok = t("t") || (q.get("utm_content") || "");
  const ref = (req.headers.referer || "").slice(0, 300);
  // funnel OPEN semantics: only the /open pixel logs OPEN; per-request line removed so asset loads never count as opens (t_cad1f16e 2026-11-28)
}

function serveStatic(url, req, res) {
  const path = url.pathname;
  if (path.includes("..")) { res.writeHead(400, { "X-Robots-Tag": NO_ROBOTS }); res.end("bad path"); return; }
  const rel = PAGES[path] || (extname(path) ? path.slice(1) : path + "/index.html");
  const file = join(ROOT, normalize(rel));
  if (!file.startsWith(ROOT) || !existsSync(file)) { notFound(req, res); return; }
  const ext = extname(file).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "X-Robots-Tag": NO_ROBOTS, "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=300" });
  res.end(readFileSync(file));
}

function notFound(req, res) {
  const file = join(ROOT, "404.html");
  res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": NO_ROBOTS });
  res.end(readFileSync(file));
}

function thanksPage() {
  const file = join(ROOT, "thanks.html");
  if (existsSync(file)) return readFileSync(file, "utf8");
  return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex, nofollow\"><title>Message Sent</title><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><link rel=\"stylesheet\" href=\"/style.css\"></head><body><main class=\"wrap page\"><h1>Your note is on its way to the shop.</h1></main></body></html>";
}

async function relayContact(req, res) {
  let sent = false;
  try {
    const body = await new Promise((resolve, reject) => readBody(req, 60000, resolve));
    const f = Object.fromEntries(new URLSearchParams(body));
    const name = String(f.name || "").slice(0, 200);
    const email = String(f.email || "").slice(0, 200);
    const message = String(f.message || "").slice(0, 4000);
    const honeypot = String(f.company || "");
    if (honeypot) { res.writeHead(303, { Location: "/thanks" }); res.end(); return; }
    if (!name || !email.includes("@") || !message) throw new Error("empty fields");
    if (!process.env.BREVO_API_KEY) throw new Error("BREVO_API_KEY not set");
    const payload = {
      sender: { name: "The Crooked Nook (demo site)", email: process.env.MAIL_ALIAS || "jarvis+websites@onsmalltalk.com" },
      replyTo: { name: name, email: email },
      to: [{ email: process.env.MAIL_TO || "jarvis+websites@onsmalltalk.com", name: "Crooked Nook demo forms" }],
      subject: "[DEMO BUILD] The Crooked Nook storefront contact — " + name,
      textContent: "Name: " + name + "\nEmail: " + email + "\n\n" + message + "\n\n(via the Crooked Nook demo site contact form)",
      htmlContent: "<p><b>Name:</b> " + escapeHtml(name) + "<br><b>Email:</b> " + escapeHtml(email) + "</p><p>" + escapeHtml(message).replace(/\n/g, "<br>") + "</p><p style='color:#777;font-size:12px'>(via the Crooked Nook demo site contact form)</p>",
      messagePlaceholder: "messageId",
    };
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const txt = await r.text();
    console.log("RELAY " + r.status + " " + txt.slice(0, 200));
    if (r.status >= 400) { console.log("MAILERR relay failed " + r.status); res.writeHead(502, { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": NO_ROBOTS }); res.end(fallbackForm("The message didn't go through on the first try. Email us at admin@crookednookmi.com and we'll pick it up from there.")); return; }
    sent = true;
    res.writeHead(303, { Location: "/thanks" }); res.end();
  } catch (e) {
    console.log("MAILERR " + (e && e.message));
    if (!sent) { res.writeHead(502, { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": NO_ROBOTS }); res.end(fallbackForm("Something went wrong on the way to our inbox. Please email admin@crookednookmi.com and we'll answer just the same.")); }
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fallbackForm(note) {
  return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex, nofollow\"><title>Try our email instead — The Crooked Nook, Laingsburg MI</title><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><link rel=\"stylesheet\" href=\"/style.css\"></head><body><div class=\"topline\" aria-hidden=\"true\"></div><header class=\"site\"><p class=\"brand mono\"><a href=\"/\">The Crooked <em>Nook</em></a></p></header><main id=\"main\"><div class=\"wrap page\"><p class=\"lab mono\">Not quite sent</p><h1>The direct route, then.</h1><p>" + note + "</p><p><a class=\"btn\" href=\"mailto:admin@crookednookmi.com\">Email admin@crookednookmi.com</a> <a class=\"ghost\" style=\"color:var(--ink);border-color:var(--rule)\" href=\"/\">Back to the store</a></p></div></main><footer><p class=\"footline\">The Crooked Nook &mdash; books, gifts &amp; stuffies &middot; Laingsburg's only bookstore</p><p class=\"footline\">260 E Grand River Road, Laingsburg, MI 48848 &middot; downtown Laingsburg</p></footer></body></html>";
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, ORIGIN); } catch (e) { res.writeHead(400); res.end("bad url"); return; }
  req.ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ua = String(req.headers["user-agent"] || "");
  if (req.method === "GET" && url.pathname === "/healthz") { res.writeHead(200, { "Content-Type": "text/plain", "X-Robots-Tag": NO_ROBOTS }); res.end("ok"); return; }
  if (req.method === "GET" && url.pathname === "/open") {
    // Email open pixel: 1x1 GIF. Token in ?t= or utm_content — joinable to the pitch row.
    const q = url.searchParams;
    const tok = (q.get("t") || q.get("utm_content") || "").replace(/[^\w.-]/g, "").slice(0, 96);
    console.log("OPEN " + "crooked-nook" + " " + JSON.stringify({ t: tok, ref: encodeURIComponent((req.headers.referer || "").slice(0, 300)), ip: req.ip, ua: ua.slice(0, 60), ts: new Date().toISOString() }));
    res.writeHead(200, { "Content-Type": "image/gif", "Cache-Control": "no-store", "X-Robots-Tag": NO_ROBOTS });
    res.end(readFileSync(join(ROOT, "pixel.gif")));
    return;
  }
  if (req.method === "GET" || req.method === "HEAD") { funnelTags(url, req, ua); serveStatic(url, req, res); return; }
  if (req.method === "POST" && url.pathname === "/contact") { relayContact(req, res); return; }
  res.writeHead(405, { "X-Robots-Tag": NO_ROBOTS }); res.end("method not allowed");
});

server.listen(PORT, () => console.log("listening on " + PORT));
