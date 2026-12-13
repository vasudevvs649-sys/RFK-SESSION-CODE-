RFK MD pairing site (website + backend in one)

Run on your phone (Termux) or PC:   npm install && npm start   then open http://localhost:3000
Deploy on Render:  push this folder to GitHub > New Web Service > it reads render.yaml.

How it works: you enter your number, get an 8-character code, type it in
WhatsApp > Linked devices > Link with phone number. Your session ID (RFKMD~...)
is then sent to your own WhatsApp chat. Nothing is saved on the server.

IMPORTANT: the session ID format is in encodeSession() in server.js. It must match
how your bot reads SESSION_ID. Change that one function if your bot expects another format.
Change the name/owner in public/config.js.
Deploy section: set "repo" in public/config.js (Heroku, Render and Koyeb buttons are built from it).
