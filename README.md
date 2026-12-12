# Docchat: chat with your documents (RAG)

## Run it locally
```bash
cp server/.env.example server/.env   # then fill in server/.env (see below)
npm install
npm run dev                          # web http://localhost:3000, API :4000
```
Needs Node 22+ and three free accounts: 
- **Neon** (console.neon.tech): create a project, copy the *pooled* connection string into `DATABASE_URL`. Tables and the pgvector extension are created automatically on first request.
- **Groq** (console.groq.com/keys): `LLM_API_KEY`, used to write answers.
- **Google AI Studio** (aistudio.google.com/apikey): `EMBED_API_KEY`, used only to embed text.
- `JWT_SECRET`: any long random string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

The server refuses to start, and says which value is missing, if a required one is blank.

## Deploy on Vercel (two projects, one repo)
1. Push the repo to GitHub.
2. **API:** Vercel > New Project > this repo > Root Directory `server`. Add env vars `JWT_SECRET`, `LLM_API_KEY`, `DATABASE_URL`, `EMBED_API_KEY` (optionally `LLM_MODEL`, `MIN_SCORE`). Deploy, and copy its URL.
3. **Web:** a second project from the same repo, Root Directory `web`, env var `API_URL=https://<your-api-project>.vercel.app` (exactly `API_URL`, not `NEXT_PUBLIC_API_URL`, no trailing slash or `/api`; set it *before* deploying; it is read at build time). Deploy and open this URL.
4. If the API returns a Vercel login page, turn off Deployment Protection for the API project.

The web app proxies `/api/*` to the API, so the login cookie stays on one domain.

## How it works
1. **Auth**: email + bcrypt password, JWT in an httpOnly cookie.
2. **Ingest**: PDF text is extracted per page (`unpdf`), split on line boundaries into ~900-char chunks (overlap is whole lines), embedded with `gemini-embedding-001` (768 dims) and stored in Neon Postgres with pgvector. The original file is not stored, only extracted text.
3. **Ask**: embed the question, then a pgvector cosine query over *only that user's* chunks returns the top 6. Anything below `MIN_SCORE` is dropped; if nothing is left, no LLM call is made. The rest go to the LLM as delimited, untrusted data.
4. **Verify**: The model must return JSON with `[n]` markers plus a verbatim quote per citation. The server checks each quote literally appears in the cited excerpt. Unverifiable citations are dropped; if none survive, the user sees "I couldn't find a reliable answer", not a guess.

## How each early-user concern is handled
| Concern | Decision |
|---|---|
| Wrong answer worse than none | Relevance floor (no LLM call below it), "answer null" instruction, server-side quote verification |
| See where it came from | Every answer lists file, page and the exact quoted passage |
| Privacy | `user_id` taken from the signed session on every query; chunks carry `user_id`; delete by `id AND user_id`; every query filters on `user_id`. **Caveat:** text now goes to two third parties (Gemini for embeddings, Groq for answers); see risks |
| Newer versions | Same filename: the old doc and its chunks are replaced in one transaction, and the UI says so. Similar names (`contract.pdf` vs `contract_v2.pdf`): both are kept, but the UI warns and offers a one-click delete of the other |
| Long PDFs with tables | Per-page extraction, line-preserving chunks (a table row is not split mid-line). **Weak spot**: complex tables flatten into text and can lose column meaning |
| Documents by others | Prompt-injection defence: excerpts are data in the user turn, system prompt forbids following them, output is rendered as plain text (no links/images), citations are verified |
| Delete means gone | Hard `DELETE` with cascade, no soft delete. **Caveat:** Postgres keeps dead rows until vacuum, and Neon retains point-in-time history for its restore window, so "gone" means gone from the app and queries, not instantly from storage |

## Trade-offs and what I left out
- **Neon Postgres + pgvector, no separate vector DB.** I started on SQLite (zero setup) and moved to Neon for Vercel, because serverless functions have no persistent disk. Exact cosine search with a `user_id` filter, no ANN index; fine for a user's own documents.
- **Hosted embeddings.** A local model (what I first used, for privacy) does not fit a Vercel function, so embeddings come from Gemini. This is a deliberate privacy trade.
- **Upload limit 4 MB and 600 chunks**: Vercel functions accept ~4.5 MB bodies, and Gemini's free tier is rate-limited. Larger files need direct-to-storage upload and a background job.
- **No OCR** (scanned PDFs are rejected with a clear message), **no DOCX**, no per-table extraction, no hybrid/BM25 search or reranker.
- **Single-turn Q&A**, no chat history or follow-ups (follow-ups need query rewriting; I'd rather do it right later).
- Replacement is automatic by exact filename only; near-duplicate names are flagged, not auto-replaced (a guess could silently delete the wrong file). No version history UI.
- No email verification, password reset, account deletion, or per-user storage quotas. Rate limits are in memory per server instance (auth per IP, chat per user), so on serverless they are best-effort, not a hard guarantee.
- No automated tests yet. See risks.

## Biggest risks
1. Table-heavy PDFs: retrieval can find the right page but extraction may scramble the numbers. A cited quote can be verbatim yet misleading out of its table context.
2. Verbatim-quote checking proves a quote exists, not that it supports the claim. A human still reads the quote.
3. **Privacy of free tiers**: document text goes to Google (embeddings) and question plus excerpts to Groq. Google's free tier says it may use submitted content to improve its products. Users must be told, and a real product would use paid tiers or self-hosted models.
4. The relevance floor (`MIN_SCORE`, default 0.5) is a guess for Gemini embeddings and needs tuning on a real evaluation set. The server logs each question's top score to help. Too low costs LLM calls (the quote check still protects answers); too high refuses answerable questions. Top scores for relevant passages were seen just under 0.5, so the deployed API sets `MIN_SCORE=0.35`.
5. Neon free tier sleeps when idle, so the first request after a pause is slow. Long uploads depend on the function time limit and Gemini rate limits.

## AI setup
See `CLAUDE.md` (rules given to the assistant) and `AI_WRONG.md` (where the AI was wrong and how it was caught).

## Demo video
TODO: https://drive.google.com/file/d/1OB1ecbu7UTxVMXnU8pbw8ruslYKtf8QU/view?usp=sharing
