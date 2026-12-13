# NexaAI — Multi-Model AI Chatbot (MERN Stack)

NexaAI is a production-style, full-stack multi-model AI assistant built with the **MERN stack** (MongoDB, Express.js, React + Vite, Node.js). It unifies **OpenAI (ChatGPT)**, **Google Gemini**, and **DeepSeek** behind a clean, responsive workspace with real-time Server-Sent Events (SSE) streaming, automatic provider fallback, document & image analysis, voice interaction, live web search citations, and custom AI personas.

---

## Key Features

### Multi-Model AI & Automatic Fallback
- **3 AI Providers**: OpenAI (`gpt-4o-mini`, `gpt-4o`, `gpt-4.1-mini`), Google Gemini (`gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-2.0-flash`), and DeepSeek (`deepseek-chat`, `deepseek-reasoner`).
- **Automatic Failover Chain**: Primary provider `OpenAI → Gemini → DeepSeek`. If the selected provider fails due to API error, quota exhaustion, or unavailability, NexaAI automatically switches to the next configured provider and displays a visible fallback notification banner (never switches silently).
- **Zero Client Secrets**: All API keys stay strictly on the Node.js backend.

### Conversational Experience
- Real-time SSE streaming with **Stop Generation** (`Esc`) and **Continue Generating**.
- Edit previous user messages and re-run from that point, or regenerate/retry assistant responses.
- Pin, archive, rename, search, and paginate conversation history.
- Markdown rendering (`react-markdown` + `remark-gfm`) with syntax-highlighted code blocks and one-click **Copy Code**.
- Suggested follow-up questions, AI-generated conversation titles, Like/Dislike feedback, and message timestamps.
- Download conversations as **TXT** or **PDF**, or create secure read-only **Share Links**.

### Advanced AI Tools
- **Document & Image Analyzer**: Upload PDF, DOCX, TXT, CSV, and images (PNG, JPG, WEBP, GIF). Extracts document text on the backend (`pdf-parse`, `mammoth`) and sends images to vision-capable models (OpenAI / Gemini).
- **Voice Assistant**: Browser Speech-to-Text microphone input and Text-to-Speech read-aloud playback with Stop control (Web Speech API).
- **AI Writing Assistant**: Draft emails, fix grammar, rewrite tone, summarize, translate languages, write product descriptions, blog posts, and programming explanations.
- **Coding Assistant**: Generate, explain line-by-line, debug, and optimize code in Java, JavaScript, Python, C, C++, and SQL.
- **Web Search Mode**: Live web search integration (Tavily / Serper / DuckDuckGo / Wikipedia fallback) displaying distinct **Web Search Sources** alongside AI synthesis.
- **Custom AI Personas**: 6 built-in starter personas + CRUD for custom system instruction personas.
- **Usage & API Monitoring**: Per-user token tracking, daily request caps, rate limiting, and provider latency/error logs.

---

## Project Structure

```text
nexa-ai/
  client/
    src/
      components/
        Auth/
        Chat/
        Layout/
        Tools/
      context/
      hooks/
      pages/
      services/
      styles/
      utils/
      App.jsx
      main.jsx
  server/
    config/
    controllers/
    middleware/
    models/
    routes/
    services/
      ai/
        openai.js
        gemini.js
        deepseek.js
        aiManager.js
      webSearch.js
    tests/
    uploads/
    utils/
    app.js
    server.js
  .gitignore
  package.json
  README.md
```

---

## Prerequisites

- **Node.js** v18+ (tested on Node v24.13.1)
- **MongoDB Atlas** connection string (or local MongoDB server)
- API keys for at least one AI provider:
  - OpenAI (`OPENAI_API_KEY`)
  - Google Gemini (`GEMINI_API_KEY`)
  - DeepSeek (`DEEPSEEK_API_KEY`)

---

## Installation & Local Setup

1. **Install dependencies** (from `nexa-ai/`):
   ```bash
   npm run install:all
   ```
   Or individually:
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```

2. **Configure Backend Environment**:
   Copy `server/.env.example` to `server/.env` and fill in your credentials:
   ```env
   PORT=5000
   NODE_ENV=development
   CLIENT_URL=http://localhost:5173
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/nexaai?retryWrites=true&w=majority
   JWT_SECRET=your_long_random_secret_at_least_32_characters
   JWT_EXPIRES_IN=7d

   OPENAI_API_KEY=sk-...
   GEMINI_API_KEY=AIza...
   DEEPSEEK_API_KEY=sk-...
   AI_ENABLED_PROVIDERS=openai,gemini,deepseek

   # Optional enhanced web search providers
   TAVILY_API_KEY=
   SERPER_API_KEY=
   ```

3. **Configure Frontend Environment (Optional)**:
   In development, Vite proxies `/api` to `http://localhost:5000` automatically. For separate hosting, copy `client/.env.example` to `client/.env` and set `VITE_API_BASE_URL`.

4. **Run Development Servers**:
   Terminal 1 (Backend):
   ```bash
   npm run dev:server
   ```
   Terminal 2 (Frontend):
   ```bash
   npm run dev:client
   ```
   Open `http://localhost:5173` in your browser.

---

## Verification & Testing

- **Backend API & Fallback Tests**:
  ```bash
  cd server
  npm test
  ```
- **Frontend Production Build**:
  ```bash
  cd client
  npm run build
  ```

---

## Deployment Notes

1. **Backend (Render / Railway / Fly.io / VPS)**:
   - Set all environment variables from `server/.env.example` in your host dashboard.
   - Set `CLIENT_URL` to your deployed frontend origin (e.g., `https://nexaai.example.com`).
   - Start command: `npm start` inside `server/`.
2. **Frontend (Vercel / Netlify / Cloudflare Pages)**:
   - Build command: `npm run build` inside `client/`.
   - Output directory: `client/dist`.
   - Set `VITE_API_BASE_URL` to `https://your-backend-domain.com/api`.
   - Configure SPA rewrite (`/* -> /index.html`) for React Router routes (`/login`, `/register`, `/shared/:shareToken`).
