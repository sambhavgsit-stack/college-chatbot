# Language-Agnostic Campus Assistant: Project Guide

## Problem
Students ask the same questions about exams, fees, hostel and placements. The answers sit in PDFs, scanned notices and photos, often in English, while students ask in Hindi or Hinglish.

## Objectives
1. Answer from official college documents only, and show the source.
2. Accept questions in English, Hindi and Hinglish.
3. Read scanned notices and photos with OCR.
4. Tell staff what students ask that the documents do not cover.

## Architecture

```mermaid
flowchart TD
  subgraph Ingestion
    U[Faculty upload] --> E[Text extraction]
    E -->|scan or photo| O[Tesseract OCR]
    E --> C[Page-aware chunking]
    O --> C
    C --> V[Embeddings]
    V --> DB[(MongoDB Atlas: passages and vector index)]
  end
  subgraph Answering
    Q[Student question] --> R[Rewrite follow-ups and Hindi to English]
    R --> K[BM25 keyword ranking]
    R --> S[Atlas Vector Search]
    DB --> K
    DB --> S
    K --> F[Weighted rank fusion, top 5]
    S --> F
    F --> L[LLM on Groq, grounded prompt]
    L --> A[Answer with citations]
  end
```

## How each stage works
- **Extraction:** PDF text with pdf.js, DOCX with mammoth. A PDF page with almost no selectable text is rendered to an image and sent to OCR.
- **OCR:** Tesseract (LSTM engine) with English and Hindi data, after greyscale conversion and resizing.
- **Chunking:** about 900 characters with 150 overlap, split at sentence boundaries, never across pages. Each FAQ stays whole.
- **Embeddings:** `multilingual-e5-small` locally (384 dimensions) or `gemini-embedding-001` hosted (768 dimensions).
- **Vector database:** MongoDB Atlas Vector Search, an approximate nearest-neighbour (HNSW) index with cosine similarity. On a database without it, the same vectors are compared in memory.
- **Retrieval:** BM25 and vector similarity, merged by weighted Reciprocal Rank Fusion: `score = sum(weight / (60 + rank))`, keyword weight 0.5, vector weight 1.
- **Generation:** `openai/gpt-oss-120b` on Groq. It may use only the retrieved passages, must cite them, and returns a marker when they do not hold the answer.

## Before and after

| | Earlier version | Now |
|---|---|---|
| Context sent to the model | Every document, every time | 5 most relevant passages |
| Grows with more documents | Prompt grows until it fails | Prompt size stays bounded |
| Sources | None | Document and page |
| Scans and photos | Not readable | OCR |
| Follow-up questions | No memory | Last 6 messages |

## Evaluation
`npm run evaluate`: 24 answerable questions over 17 passages from a fictional college, local model.

**These settings differ from the app:** the script uses 300-character chunks (60 overlap) and no similarity cut-off, while the app uses 900 (150) with a cut-off. At 900 the sample corpus has too few passages to compare methods, and hit@5 is generous even at 17.

| Method | hit@1 | hit@5 | MRR | Hindi hit@5 |
|---|---|---|---|---|
| Keyword (BM25) | 54% | 63% | 0.57 | 0% |
| Vector | 79% | 100% | 0.89 | 100% |
| Hybrid | 75% | 100% | 0.86 | 100% |

**Reading the results:** adding embeddings is what makes Hindi questions work on English documents. Hybrid ties vector search on hit@5 and is slightly behind on hit@1 here; it is kept because exact terms (course codes, names, form numbers) are where keyword matching helps, which this small set does not test.

**Limits of this evaluation:** the set is small and synthetic. It measures retrieval only, not the quality of the generated answer, and not the Gemini embeddings or the query rewrite. For the report, add 30 to 50 real questions from classmates with your college's real notices.

## Security
Hashed passwords (bcrypt), signed tokens, role checks, rate limits, upload size and type limits, restricted CORS, and an instruction to the model to ignore commands inside documents (this lowers, but does not remove, prompt-injection risk).

## Limitations
- OCR struggles with handwriting, tables, blurred or tilted photos.
- A page that mixes typed text and a scanned image is read for the typed text only.
- The keyword (BM25) index is held in memory: suited to thousands of passages, not millions.
- A new upload takes a short while to appear in the Atlas vector index.
- The model can still misread a passage, which is why sources are shown.

## Future work
Atlas Search for the keyword half, a re-ranking model, WhatsApp or Telegram access, table extraction, per-department knowledge bases.

## Viva questions
**What is RAG?** Retrieve relevant passages first, then have the language model answer from them.

**Why not fine-tune a model?** Notices change weekly. RAG updates on upload, costs nothing to retrain, and can cite its source.

**Why chunk with overlap?** Embeddings of long text blur topics. Overlap stops a fact being cut in half at a boundary.

**What is an embedding?** A vector representing meaning, so similar sentences lie close together, even across languages.

**Why BM25 as well as vectors?** BM25 matches exact words; vectors match meaning. Rank fusion combines them without comparing their different score scales.

**How do you reduce hallucination?** Grounded prompt, low temperature, a refusal marker, and visible citations. It is reduced, not eliminated.

**What are hit@k and MRR?** hit@k: how often a correct passage is in the top k. MRR: the average of 1 / rank of the first correct passage.

**Which vector database and why?** MongoDB Atlas Vector Search: the passages and their vectors live in the database the project already uses, so there is no second service to keep in sync.

**What is HNSW?** A layered graph over the vectors. A search hops toward closer neighbours instead of comparing against every vector, trading a little accuracy for speed.

**How does it scale?** Vector search is already in Atlas; the next step is moving the keyword half to Atlas Search too.
