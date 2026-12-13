# Campus Assistant (backend)

Multilingual (English, Hindi, Hinglish) college assistant using Retrieval-Augmented Generation (RAG) and OCR.
Frontend: see [`../frontend`](../frontend)

Project report material and viva notes: [docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md)

## Run locally

Needs Node 22.13+, a MongoDB URI and a Groq API key.

```bash
npm install
cp .env.example .env     # fill in the values
npm start                # http://localhost:5001
npm test                 # unit and OCR tests
npm run evaluate         # retrieval accuracy on the sample corpus
```

The first local run downloads the embedding model (about 120 MB).

## Deploy on Render

Set these environment variables **before** deploying this version:

| Variable | Why |
|---|---|
| `ADMIN_PASSWORD`, `FACULTY_PASSWORD` | The old default passwords no longer work. Without these you cannot log in. |
| `JWT_SECRET` | Keeps people logged in across restarts. |
| `GEMINI_API_KEY` | Enables semantic search. Free key from Google AI Studio. Without it Render uses keyword search only. |
| `NODE_VERSION` | `22` (or newer). |

Keep your existing `MONGODB_URI`, `GROQ_API_KEY` and Cloudinary values. Documents uploaded with the old version are indexed automatically on first start.

The free instance has 512 MB of RAM. OCR of large scans is the heaviest task; if the service restarts during uploads, lower `OCR_MAX_PAGES` or set `OCR_LANGS=eng`.

## Vector database

Uses MongoDB Atlas Vector Search. The index is created automatically on first start. If the logs say it is unavailable, create it in Atlas (Search & Vector Search, Create index, type Vector Search) on the `chunks` collection, named `chunk_vectors_768` for Gemini or `chunk_vectors_384` for the local model:

```json
{ "fields": [{ "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" }] }
```

The admin panel's Test RAG tab shows whether a search used Atlas or the in-memory fallback.

## Remove a document from the command line

```bash
node scripts/remove-document.js biodata          # lists matches
node scripts/remove-document.js biodata --yes    # deletes them
```

## API

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/chat`, `/chat/stream` | public | Answer with sources |
| POST | `/ocr` | public | Text from a student's photo (not stored) |
| POST | `/feedback` | public | Thumbs up or down |
| GET | `/download/:id` | public | Downloadable files |
| POST | `/login`, `/change-password` | public, staff | Authentication |
| POST | `/users` | admin | Add faculty |
| POST | `/upload`, `/faq` | staff | Add knowledge |
| GET, DELETE | `/knowledge`, `/knowledge/:id` | staff | List, remove |
| POST | `/retrieve` | staff | Inspect retrieval |
| GET | `/analytics` | staff | Usage and unanswered questions |
