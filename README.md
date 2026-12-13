# College Assistant

A multilingual (English, Hindi, Hinglish) campus assistant built on Retrieval-Augmented Generation:
OCR for scanned notices and photos, hybrid BM25 + vector retrieval, and cited answers from official documents.

Live app: https://college-chatbot-tan.vercel.app

| Folder | What it is | Deployed on |
|---|---|---|
| [`frontend/`](frontend/) | React 19 student chat and faculty admin panel | Vercel (Root Directory `frontend`) |
| [`backend/`](backend/) | Node.js 22 and Express 5 API, RAG engine, OCR | Render (Root Directory `backend`) |

The architecture, evaluation results and viva notes are in [`backend/docs/PROJECT_GUIDE.md`](backend/docs/PROJECT_GUIDE.md).

## Run locally

```bash
# backend (needs a MongoDB URI and a Groq API key in backend/.env)
cd backend
cp .env.example .env
npm install
npm start            # http://localhost:5001
npm test

# frontend (new terminal)
cd frontend
cp .env.example .env # points to the local backend
npm install
npm start            # http://localhost:3000
```

Never commit `.env` files. Real passwords and API keys live only in the Render and Vercel settings.
