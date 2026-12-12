# Docchat: chat with your documents (RAG)

## Run it
```bash
cp .env.example server/.env      # add a free LLM_API_KEY (console.groq.com/keys) and a long random JWT_SECRET
npm install
npm run dev                      # web http://localhost:3000, API :4000
```
Node 20+. The first upload downloads a ~25 MB local embedding model (cached afterwards).

## How it works
1. **Auth**: email + bcrypt password, JWT in an httpOnly cookie. Next proxies `/api/*` to Express, so the cookie is same-origin.
2. **Ingest**: PDF text is extracted per page (`unpdf`), split on line boundaries into ~900-char chunks, embedded locally (MiniLM via transformers.js) and stored in SQLite. The original file is not stored, only extracted text.
3. **Ask**: embed the question, cosine-score only *that user's* chunks, keep the top 6 above a relevance floor, send them to the LLM (Groq's free Llama 3.3 70B by default, any OpenAI-compatible API via env) as delimited, untrusted data.
4. **Verify**: The model must return JSON with `[n]` markers plus a verbatim quote per citation. The server checks each quote literally appears in the cited excerpt. Unverifiable citations are dropped; if none survive, the user sees "I couldn't find a reliable answer", not a guess.

## How each early-user concern is handled
| Concern | Decision |
|---|---|
| Wrong answer worse than none | Relevance floor (no LLM call below it), "answer null" instruction, server-side quote verification |
| See where it came from | Every answer lists file, page and the exact quoted passage |
| Privacy | `user_id` taken from the signed session on every query; chunks carry `user_id`; delete by `id AND user_id`; local embeddings; the only third party is the LLM provider you configure |
| Newer versions | Uploading the same filename replaces the old doc and its chunks in one transaction |
| Long PDFs with tables | Per-page extraction, line-preserving chunks (a table row is not split mid-line). **Weak spot**: complex tables flatten into text and can lose column meaning |
| Documents by others | Prompt-injection defence: excerpts are data in the user turn, system prompt forbids following them, output is rendered as plain text (no links/images), citations are verified |
| Delete means gone | Hard `DELETE` with cascade and `secure_delete=ON`. No soft delete |

## Trade-offs and what I left out
- **SQLite + brute-force cosine** instead of a vector DB: fine to ~100k chunks per user, one less thing to run. Swap to pgvector when needed.
- **No OCR** (scanned PDFs are rejected with a clear message), **no DOCX**, no per-table extraction, no hybrid/BM25 search or reranker.
- **Single-turn Q&A**, no chat history or follow-ups (follow-ups need query rewriting; I'd rather do it right later).
- Replacement is by filename only. No version history UI.
- No email verification, password reset, account deletion, or per-user storage quotas. Rate limits exist on auth and chat.
- No automated tests yet. See risks.

## Biggest risks
1. Table-heavy PDFs: retrieval can find the right page but extraction may scramble the numbers. A cited quote can be verbatim yet misleading out of its table context.
2. Verbatim-quote checking proves a quote exists, not that it supports the claim. A human still reads the quote.
3. Question text and retrieved excerpts are sent to the configured LLM provider; users should be told.
4. Relevance floor (0.3) is a guess and needs tuning on a real evaluation set. I have not built one.
5. Single-process SQLite and in-memory scoring will not scale horizontally.

## AI setup
See `CLAUDE.md`. **TODO before submitting (author):** `AI_WRONG.md`, one real place the AI was wrong and how you caught it. Don't fabricate it; write it from your own build session.
