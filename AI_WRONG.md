# Where the AI was wrong, and how it was caught

**The mistake: rate limits that every user shared.** The AI added `express-rate-limit` (30 auth attempts per 15 min, 20 chats per min) and it looked correct. But in this app the browser never talks to Express directly: Next.js proxies `/api/*`, so Express sees one client IP (the proxy) for everyone, and `trust proxy` was not set. All users together shared one bucket. Single-user testing never shows this; several reviewers testing at once would have been locked out.

**How it was caught:** reviewing the finished repo against the brief ("we'll sign up and test it ourselves"), by asking what happens when several people use it at the same time and tracing where the request IP comes from. Fix: `trust proxy` set to 1, and the chat limiter keyed by signed-in user id instead of IP.

**Two more AI mistakes found in the same review:**
- The README setup command (`cp .env.example server/.env`) pointed at a file that was not there, and placeholder text in the env example loaded as real values, so following the README gave "Something went wrong" on every question. Fix: placeholder-safe env loading, fail-fast on a missing key, corrected steps.
- The README claimed table rows are never split mid-line, but the chunk overlap sliced characters (`slice(-150)`). Fix: overlap now uses whole lines.

