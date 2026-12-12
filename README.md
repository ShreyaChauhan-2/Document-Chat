# Docchat: chat with your documents (RAG)

## Run it
```bash
cp server/.env.example server/.env   # then edit server/.env: set JWT_SECRET and LLM_API_KEY
npm install
npm run dev                          # web http://localhost:3000, API :4000
```
Needs Node 22+. 
`JWT_SECRET` is any long random string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`); `LLM_API_KEY` is a free key from console.groq.com/keys. The server refuses to start without the key and says why. If deployed, expose only the Next app, not port 4000 (rate limiting trusts the proxy's forwarded IP). The first upload downloads a ~25 MB local embedding model (cached afterwards).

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
| Newer versions | Same filename: the old doc and its chunks are replaced in one transaction, and the UI says so. Similar names (`contract.pdf` vs `contract_v2.pdf`): both are kept, but the UI warns and offers a one-click delete of the other |
| Long PDFs with tables | Per-page extraction, line-preserving chunks (a table row is not split mid-line). **Weak spot**: complex tables flatten into text and can lose column meaning |
| Documents by others | Prompt-injection defence: excerpts are data in the user turn, system prompt forbids following them, output is rendered as plain text (no links/images), citations are verified |
| Delete means gone | Hard `DELETE` with cascade, `secure_delete=ON`, and a WAL checkpoint so text does not linger in the `-wal` file. No soft delete |

## Trade-offs and what I left out
- **SQLite + brute-force cosine** instead of a vector DB: fine to ~100k chunks per user, one less thing to run. Swap to pgvector when needed.
- **No OCR** (scanned PDFs are rejected with a clear message), **no DOCX**, no per-table extraction, no hybrid/BM25 search or reranker.
- **Single-turn Q&A**, no chat history or follow-ups (follow-ups need query rewriting; I'd rather do it right later).
- Replacement is automatic by exact filename only; near-duplicate names are flagged, not auto-replaced (a guess could silently delete the wrong file). No version history UI.
- No email verification, password reset, account deletion, or per-user storage quotas. Rate limits: auth per client IP, chat per signed-in user.
- No automated tests yet. See risks.

## Biggest risks
1. Table-heavy PDFs: retrieval can find the right page but extraction may scramble the numbers. A cited quote can be verbatim yet misleading out of its table context.
2. Verbatim-quote checking proves a quote exists, not that it supports the claim. A human still reads the quote.
3. Question text and retrieved excerpts are sent to the configured LLM provider; users should be told.
4. Relevance floor (0.3) is a guess and needs tuning on a real evaluation set. I have not built one.
5. Single-process SQLite and in-memory scoring will not scale horizontally.

## AI setup
See `CLAUDE.md` (rules given to the assistant) and `AI_WRONG.md` (where the AI was wrong and how it was caught).

## Demo video
TODO: https://drive.google.com/file/d/1OB1ecbu7UTxVMXnU8pbw8ruslYKtf8QU/view?usp=sharing
