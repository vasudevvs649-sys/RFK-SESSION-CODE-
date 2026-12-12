const express = require("express");
const path = require("path");
const fs = require("fs-extra");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  delay,
  makeCacheableSignalKeyStore,
  Browsers,
  jidNormalizedUser
} = require("@whiskeysockets/baileys");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const TEMP_DIR = path.join(__dirname, "temp");
fs.ensureDirSync(TEMP_DIR);

function makeId(length = 8) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

app.get("/pair", async (req, res) => {
  const id = makeId();
  const sessionPath = path.join(TEMP_DIR, id);
  let num = (req.query.number || "").replace(/[^0-9]/g, "");

  if (num.length < 10) {
    return res.status(400).json({ error: "Enter a valid phone number with country code (e.g., 919074804172)." });
  }

  async function startPairing() {
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    try {
      const sock = makeWASocket({
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "silent" }))
        },
        printQRInTerminal: false,
        logger: pino({ level: "silent" }),
        browser: Browsers.macOS("Chrome")
      });

      if (!sock.authState.creds.registered) {
        await delay(2000);
        const code = await sock.requestPairingCode(num);
        const formattedCode = code?.match(/.{1,4}/g)?.join("-") || code;
        if (!res.headersSent) {
          res.json({ code: formattedCode });
        }
      }

      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === "open") {
          await delay(4000);
          try {
            const credsFile = path.join(sessionPath, "creds.json");
            const credsData = await fs.readFile(credsFile);
            const finalSessionId = `RFKMD~${Buffer.from(credsData).toString("base64")}`;
            const userJid = jidNormalizedUser(sock.user.id);

            const sentMsg = await sock.sendMessage(userJid, { text: finalSessionId });
            await sock.sendMessage(
              userJid,
              {
                text:
                  `✅ *RFK MD SESSION GENERATED*\n\n` +
                  `Copy the *RFKMD~* code above and paste it into your bot's *SESSION_ID* variable.\n\n` +
                  `⚠️ Do not share this code with anyone.\n\n` +
                  `© *RFK MD | CyberGhost MD*`
              },
              { quoted: sentMsg }
            );
          } catch (err) {
            console.error("Session send error:", err);
          } finally {
            await delay(2000);
            try { sock.ws.close(); } catch (_) {}
            await fs.remove(sessionPath);
          }
        } else if (
          connection === "close" &&
          lastDisconnect?.error?.output?.statusCode !== 401
        ) {
          startPairing();
        }
      });
    } catch (error) {
      await fs.remove(sessionPath);
      if (!res.headersSent) {
        res.status(500).json({ error: "Server error. Please try again." });
      }
    }
  }

  await startPairing();
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`RFK MD Session Generator running on http://localhost:${PORT}`);
});
