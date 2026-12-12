# Where the AI was wrong, and how it was caught

**The mistake: rate limits that every user shared.** The AI added `express-rate-limit` (30 auth attempts per 15 min, 20 chats per min) and it looked correct. But in this app the browser never talks to Express directly: Next.js proxies `/api/*`, so Express sees one client IP (the proxy) for everyone, and `trust proxy` was not set. All users together shared one bucket. Single-user testing never shows this; several reviewers testing at once would have been locked out.

**How it was caught:** reviewing the finished repo against the brief ("we'll sign up and test it ourselves"), by asking what happens when several people use it at the same time and tracing where the request IP comes from. Fix: `trust proxy` set to 1, and the chat limiter keyed by signed-in user id instead of IP.


**Lesson:** the AI's code compiled and its README read well. Both were wrong in ways only visible by running it the way a stranger would.
