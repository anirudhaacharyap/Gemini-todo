# ZenTask AI (Stitch screens + Sarvam AI)

Student AI planner using your **Stitch NeoStudy / Lumina Academic** screens and **Sarvam** chat completions.

| Screen | Nav |
|--------|-----|
| Home dashboard | **Focus** |
| Tasks bento | **Tasks** |
| AI briefing + NL capture | **Brief** |
| AI chat | **Chat** |
| Task detail + breakdown | open any task |

## Setup (`.env` for Sarvam keys)

1. Get a key: https://dashboard.sarvam.ai/  
2. Edit `.env`:

```env
SARVAM_API_KEY=sk_your_key_here
SARVAM_API_KEY_2=
SARVAM_API_KEY_3=
SARVAM_MODEL=sarvam-30b
PORT=5173
```

Models: `sarvam-30b` (default) or `sarvam-105b`.

3. Run:

```powershell
cd "C:\Vibe Lounge\student-todo-ai"
npm start
```

Open **http://127.0.0.1:5173**

Keys stay on the server (`/api/chat`). The browser never sees the raw key.

## Goals

| Goal | How |
|------|-----|
| Core logic | Create / toggle / edit / delete / filters |
| Persistence | `localStorage` survives reload |
| API | Live Sarvam chat completions via `.env` keys |
| Screens | Stitch ZenTask UI + study coach |

## Files

- `index.html` / `styles.css` / `app.js` — SPA
- `server.js` — static host + Sarvam proxy
- `.env` / `.env.example` — API keys
