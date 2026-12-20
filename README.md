<div align="center">

<img alt="Slate: a song or film idea in, YouTube titles, a description and hashtags out" src=".github/assets/banner.webp" width="100%">

<br>

![React 19](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![Vite](https://img.shields.io/badge/Vite-646cff?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-0b1120?style=flat-square&logo=tailwindcss&logoColor=38bdf8)
![FastAPI](https://img.shields.io/badge/FastAPI-009485?style=flat-square&logo=fastapi&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-gpt--oss--120b-f55036?style=flat-square)

**[Live app](https://slate-one-tau.vercel.app)** · **[How to use](#how-to-use)** · **[Results](#results)** · **[How it works](#how-it-works)** · **[Run locally](#run-locally)** · **[Limits](#limits)**

</div>

<br>

Type a song or film idea, such as *"a lo-fi song about rain on a train window at 2am"*. In about 3 seconds, Slate gives you 8 YouTube titles, a description and 12 hashtags.

<p align="center">
  <img src=".github/assets/hero.webp" alt="A user types an idea, chooses Lo-fi and presses Enter. The results open with titles, a description and hashtags." width="100%">
</p>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/titles.webp" alt="The Titles tab with 8 titles and their lengths">
      <h3>Titles that fit</h3>
      Each title shows its length. YouTube cuts titles after 70 characters.
    </td>
    <td width="50%" valign="top">
      <img src=".github/assets/hashtags.webp" alt="The Hashtags tab with the first 3 tags in orange">
      <h3>Best hashtags first</h3>
      YouTube shows the first 3 above the title. Tap a tag to copy it.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/gibberish.webp" alt="Random letters with a line through them and 3 suggested ideas">
      <h3>Gibberish check</h3>
      Type random letters, and Slate puts a line through them. Click one of 3 AI ideas instead.
    </td>
    <td width="50%" valign="top">
      <img src=".github/assets/history.webp" alt="The History panel with one saved result">
      <h3>History</h3>
      Your last 10 results stay in this browser. Open them again at any time.
    </td>
  </tr>
</table>

## How to use

1. **Type your idea.** Write the mood, the story or the genre, in any language. Or click an idea under **Try**.
2. **Choose the type and the tone.** Song or Film. Cinematic, Viral or Lo-fi.
3. **Press Enter** or click **Generate**.
4. **Copy.** Click a title or a tag to copy it, or click **Copy All**. Not happy with one part? Click **Regenerate** for that part only.

Press `/` on any part of the page to go to the input.

## Results

Live test on 21 December 2026, on a local server with the real Groq API.

| Check | Result |
| --- | --- |
| 8 real ideas in English, Hindi, Spanish and Japanese | **8 of 8** worked |
| Time to a full kit | **3.0 s** median (1.7 to 3.7 s) |
| Titles over 70 characters | **0 of 64** |
| 5 gibberish inputs, such as "asdfsadf" | **5 of 5** caught, each with 3 ideas |
| Backend tests | 36 of 36 pass (Groq is mocked) |
| Screen sizes | Checked from 360 to 1920 px |

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/how-it-works-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/how-it-works-light.webp">
  <img alt="You type an idea. The web app sends it to the FastAPI server. The server asks Groq. The server checks the answer. A clear idea opens the results. Gibberish gets a line through it and 3 ideas." src=".github/assets/how-it-works-light.webp" width="100%">
</picture>

1. **Type.** You give an idea, a type and a tone.
2. **Send.** The web app sends them to the server.
3. **Check.** The server checks the input and limits each user to 10 requests a minute.
4. **Write.** Groq writes the kit as JSON. In the same call, it checks if the idea makes sense. If a model is busy, the server tries the next one.
5. **Validate.** Pydantic checks each field and removes emojis. On bad JSON, the server asks 1 more time.
6. **Show.** A clear idea opens the results. Gibberish gets a line through it and 3 ideas.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Motion, Lenis, Phosphor Icons |
| Backend | Python 3.12, FastAPI, Pydantic |
| AI | Groq: `gpt-oss-120b`. If it is busy: `qwen3.8-27b`, then `gpt-oss-20b` |
| Hosting | Vercel (frontend), Render free plan (backend), UptimeRobot (keeps the backend awake) |

## Run locally

**You need:** Git, Python 3.12, Node.js 20 or later and a free [Groq API key](https://console.groq.com/keys).

**1. Get the code.**

```bash
git clone https://github.com/suryansh04/slate
cd slate
```

**2. Start the backend.** These commands are for Windows. On Mac or Linux, use `source .venv/bin/activate` and `cp`.

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env
```

Open `backend/.env` and put your key after `GROQ_API_KEY=`. Then start the server:

```bash
uvicorn app.main:app --reload
```

**3. Start the frontend.** Use a second terminal.

```bash
cd frontend
npm ci
copy .env.example .env
npm run dev
```

Open http://localhost:5173.

**4. Check.** Optional.

```bash
cd backend && pytest && ruff check .
cd frontend && npm run lint && npm run build
```

## Deploy

1. **Render:** make a Blueprint from this repo (`render.yaml`). Set `GROQ_API_KEY`. Set `ALLOWED_ORIGINS` to the Vercel URL.
2. **Vercel:** import the repo. Set the root folder to `frontend`. Set `VITE_API_URL` to the Render URL.
3. **UptimeRobot:** add a monitor for `https://<render-url>/health`, every 5 minutes.

## Limits

- **The free Groq plan is small.** `gpt-oss-120b` allows about 100 requests a day. After that, the fallback models answer. They also have a small limit for each minute.
- **`gpt-oss-20b` is not reliable.** In one test, 4 of 5 answers had JSON that Groq rejected. So it is the last fallback.
- **Check the text before you publish.** The AI can be wrong about names and facts.
- **History stays in one browser.** There is no sign-in and no database.
- **The rate limit is in memory.** A server restart resets it.

## Project structure

```
backend/
  app/          API routes, prompts, Groq calls, checks, rate limit
  tests/        backend tests
frontend/
  src/          page, components, hooks, scroll engine
.github/assets/ README images
```

## Credits

- UI patterns: [Watermelon UI](https://ui.watermelon.sh) (MIT). Scroll patterns: [Scrolltide AI Studio skill](https://github.com/scrolltide/ai-studio-skill) (MIT).
- Icons: [Phosphor Icons](https://phosphoricons.com) (MIT). Fonts: Geist and Instrument Serif (OFL). Diagram font: Virgil from [Excalidraw](https://excalidraw.com) (MIT).
