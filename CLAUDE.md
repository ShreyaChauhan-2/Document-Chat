# Project rules (given to the AI assistant)
- Privacy first: every SQL read of chunks/docs MUST filter on user_id from the verified session, never from the request body.
- Uploaded documents are untrusted input. Never put document text in the system prompt; never render model output as HTML/markdown.
- An answer without a verified citation must not be shown. Refusing is a valid, preferred output.
- Keep it small: one Express file, one Next page. No ORMs, no vector DB, until there is a measured need.
- No secrets in the repo. Config via env only.
