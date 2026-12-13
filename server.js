import express from "express";
import pino from "pino";
import * as B from "@whiskeysockets/baileys";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const pick = k => B[k] ?? B.default?.[k];
const makeWASocket = pick("makeWASocket") ?? B.default?.default ?? B.default;
const { useMultiFileAuthState, makeCacheableSignalKeyStore, fetchLatestBaileysVersion, Browsers, DisconnectReason, BufferJSON, delay } =
  Object.fromEntries("useMultiFileAuthState makeCacheableSignalKeyStore fetchLatestBaileysVersion Browsers DisconnectReason BufferJSON delay".split(" ").map(k => [k, pick(k)]));

const PREFIX = process.env.SESSION_PREFIX || "RFKMD~";
const log = pino({ level: "silent" });
const jobs = new Map(), hits = new Map();

// The session ID format lives in this one function. If your bot reads SESSION_ID differently, change it here.
const encodeSession = creds => PREFIX + Buffer.from(JSON.stringify(creds, BufferJSON.replacer)).toString("base64");

function cleanup(id) {
  const j = jobs.get(id); if (!j) return;
  try { j.sock?.end?.(); } catch {}
  rm(j.dir, { recursive: true, force: true }).catch(() => {});
  setTimeout(() => jobs.delete(id), 10 * 60 * 1000);
}
function fail(j, msg) { if (j.state === "sent") return; j.state = "failed"; j.error = msg; cleanup(j.id); }

async function link(job, number) {
  const { state, saveCreds } = await useMultiFileAuthState(job.dir);
  let version; try { ({ version } = await fetchLatestBaileysVersion()); } catch {}
  const sock = makeWASocket({
    ...(version && { version }), logger: log, printQRInTerminal: false, browser: Browsers.ubuntu("Chrome"),
    markOnlineOnConnect: false, syncFullHistory: false,
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, log) },
  });
  job.sock = sock;
  sock.ev.on("creds.update", saveCreds);
  let asked = false;
  const ask = async () => {
    if (asked || state.creds.registered) return; asked = true;
    try { job.ok(await sock.requestPairingCode(number)); } catch (e) { job.no(e); }
  };
  setTimeout(ask, 5000);
  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (qr) ask();
    if (connection === "open" && job.state === "waiting") {
      job.state = "linked";
      try {
        await delay(2500);
        await sock.sendMessage(sock.user.id.replace(/:\d+@/, "@"), { text: encodeSession(state.creds) });
        job.state = "sent"; await delay(2500);
      } catch { fail(job, "Linked, but the session ID could not be sent. Try again."); }
      cleanup(job.id);
    }
    if (connection === "close" && (job.state === "waiting" || job.state === "linked")) {
      const code = lastDisconnect?.error?.output?.statusCode;
      // WhatsApp forces one restart right after pairing. Reconnect with the saved creds, or the link never completes.
      if (code === DisconnectReason.restartRequired) return link(job, number).catch(() => fail(job, "Could not reconnect. Get a new code and try again."));
      fail(job, "Connection closed. Get a new code and try again.");
    }
  });
}

const app = express();
app.set("trust proxy", 1);
app.use(express.static(join(dirname(fileURLToPath(import.meta.url)), "public")));

app.get("/pair", async (req, res) => {
  const number = String(req.query.number || "").replace(/\D/g, "");
  if (number.length < 8 || number.length > 15) return res.status(400).json({ error: "Enter your number with country code, digits only." });
  const now = Date.now(), recent = (hits.get(req.ip) || []).filter(t => now - t < 600000);
  if (recent.length >= 5) return res.status(429).json({ error: "Too many tries. Wait a few minutes." });
  hits.set(req.ip, [...recent, now]);
  const id = randomUUID(), job = { id, state: "waiting", dir: await mkdtemp(join(tmpdir(), "rfk-")) };
  jobs.set(id, job);
  setTimeout(() => { if (job.state === "waiting" || job.state === "linked") { job.state = "expired"; cleanup(id); } }, 4 * 60 * 1000);
  try {
    const code = await new Promise((ok, no) => { job.ok = ok; job.no = no; setTimeout(() => no(new Error("timeout")), 30000); link(job, number).catch(no); });
    res.json({ id, code: code.replace(/(.{4})(?=.)/g, "$1-") });
  } catch {
    fail(job, "WhatsApp did not return a code.");
    res.status(502).json({ error: "WhatsApp did not return a code. Check the number and try again." });
  }
});

app.get("/status", (req, res) => {
  const j = jobs.get(String(req.query.id));
  res.json(j ? { state: j.state, error: j.error } : { state: "gone" });
});

app.listen(process.env.PORT || 3000, () => console.log("RFK MD pair site is running"));
