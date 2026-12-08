# Campus Assistant (frontend)

React app for a multilingual college assistant with RAG and OCR.
Backend, architecture and project guide: https://github.com/sambhavgsit-stack/college-chatbot-backend

## Features
- Student chat without login: English, Hindi, Hinglish, streamed answers with sources
- Attach a photo of a notice (OCR), speak a question, hear the answer (browser support varies)
- Admin panel: upload (including scans), FAQ, delete, analytics, retrieval tester, accounts
- Dark, light and auto themes; works on phones

## Run locally
```bash
npm install
cp .env.example .env    # points to a local backend
npm start
```
Without `REACT_APP_API_URL` the app uses the deployed Render backend.
