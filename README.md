# TeacherAI

TeacherAI is a private, local-first workspace organized into a static frontend,
an Express API, and a standalone archived login app:

- `frontend/` contains the HTML entry pages, shared scripts, styles, and assets.
- `backend/` contains the API app, routes, controllers, middleware, and services.
- `archive/loginTeacherAi/` contains the older standalone Express login app.

## Run locally

1. In `frontend/`, run `npm install` to install the locally served icon styles.
2. In `backend/`, run `npm install`.
3. Install Ollama locally and download the model configured in `backend/.env.example`
   (default: `llama3.2:latest`). Copy `backend/.env.example` to `backend/.env`.
4. Start the API with `npm run dev` from `backend/` (or `npm start`).
5. In a second terminal, start the frontend with `npm run dev` from `frontend/` (or `npm start`).
6. Open `http://127.0.0.1:5500` in your browser and choose **Get Started**.

## Local and private data

The app is intended to run on your computer. Conversation history, lesson
summaries, uploaded PDFs, drafts, flashcards, and time-tracker data are stored
in the browser on that computer (IndexedDB or local storage); they are not
uploaded to TeacherAI's backend. Chat and summarization use the local Ollama
service by default. To keep AI requests local, leave `AI_PROVIDER=ollama` and
do not configure an external AI provider. Setting `AI_PROVIDER=openai` is
optional and sends prompts to OpenAI for processing.

Icon styles are served from the local `frontend/node_modules` installation and
fonts use system fallbacks, so the interface does not need public font or icon
CDNs. The app does not run analytics. Browser storage is specific to the
browser profile and computer; clear-site-data or removing the browser profile
will remove it.

## Landing pages

`frontend/index.html` is the default landing page served at `/`. The alternative
video-background design is `frontend/landing-video.html`; open it directly at
`/landing-video.html` to preview it. Both pages link to the same main app.

The time tracker at `frontend/timeTracker/home.html` saves tasks and timer state
in the browser's local storage. Running timers continue to accrue while you visit
other pages or close and reopen the tracker; tasks remain until deleted there.
A compact running-task list appears on every frontend page, showing up to four
active timers. Its **Time Tracker** title links back to the tracker.

The API listens on `http://localhost:3000` by default. Its health check is
`GET /api/health`; PDF extraction uses `POST /api/pdf/extract` with a
multipart `pdfFile` field; chat uses `POST /api/chat` with a JSON `content`
string. The quiz generator at `frontend/quiz/` uses `POST /api/quiz/generate`
and Ollama to create interactive multiple-choice quizzes. Set `OLLAMA_BASE_URL`
and `OLLAMA_MODEL` in `backend/.env` if your Ollama server or model differs from the defaults.
Completed quizzes can be saved as flashcards and revisited at
`frontend/flashcards/`; decks are stored in the browser's local storage.

Local HTTP development origins such as `localhost:5501` are allowed by the
backend. Set `FRONTEND_ORIGINS` in `backend/.env` for a non-local frontend
origin. Chat supports local Ollama (`AI_PROVIDER=ollama`, the default) or OpenAI
(`AI_PROVIDER=openai` with `OPENAI_API_KEY`). Ollama uses the installed
`llama3.2:latest` model by default and does not require OpenAI API credits.
The old login app is archived and is not connected to this API yet.

The archived login app can be run separately from `archive/loginTeacherAi/` with
`npm install` followed by `npm start`. It requires MongoDB and uses port 3000 by
default, so do not run it at the same time as the active API unless you configure
a different `PORT`.
