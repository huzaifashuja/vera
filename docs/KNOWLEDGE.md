# Lumi's knowledge base (Firestore vector search)

Lumi answers science questions and how-Vera-works questions only from Vera's knowledge base. It
lives in Firebase so the team can add studies and articles without a new app release.

## How it works

```
Lumi (cloud coach) --get_research / explain_vera--> kbSearch (Cloud Function, europe-west1)
                                                      1. checks sign-in and App Check
                                                      2. embeds the question (gemini-embedding-001, Vertex AI, 768 dims)
                                                      3. Firestore findNearest on kb_chunks (cosine)
                                                      4. returns the best passage per document
```

- **Collections:** `kb_docs` (one per document) and `kb_chunks` (passages with an `embedding`
  vector). The vector indexes are in `firestore.indexes.json`. `firestore.rules` keeps both closed
  to the app: only the functions read and write them.
- **Kinds:**
  - `study`: a verified paper. It must have a doi.org `url`, a `citation` and `verified: true`,
    or it is refused on upload and dropped by the app.
  - `app`: how Vera works.
  - `article`: Vera's own guides. Lumi never calls an article research.
- **Privacy:** only the question the coach passes to a tool is sent. The user's numbers are never
  sent. The private (feelings) and crisis routes never call tools, so they never reach the
  knowledge base.
- **Fallback:** if the knowledge base is off (`KB_CLOUD=false` in `.env`, or Remote Config
  `kb_cloud`), offline, slower than 7 seconds or finds nothing, the tools use the on-phone library
  (`src/agent/knowledge/research.ts`, `app.ts`).
- **Guardrails:** Lumi may link only the doi.org links that the search returned
  (`engine/guardrails.ts`).

## Add or change knowledge

1. **Studies and app topics built into the app:** edit `src/agent/knowledge/research.ts` or
   `app.ts`, then run `npm run kb:export` to refresh `knowledge/core.json`.
2. **New articles or studies:** copy `knowledge/articles/_TEMPLATE.md` to a new `.md` file in that
   folder. A study needs the doi.org link checked on doi.org and Crossref first (docs/RESEARCH.md).
3. **Upload:** run `npm run kb:upload`. Use `-- --dry` to validate only, or `-- --force` to embed
   everything again. Unchanged documents are skipped, and documents removed from the folder are
   deleted from Firestore.

The upload calls the `kbUpsert` function with `KB_ADMIN_KEY` from `.env`. The same value is stored
in Secret Manager. Never commit it.

## Deploy (once per project)

```
firebase use <project-id>
firebase functions:secrets:set KB_ADMIN_KEY     # paste the value from .env
# For a non-interactive deploy, first create functions/.env (not committed) with:
#   EMBED_MODEL=gemini-embedding-001
#   EMBED_LOCATION=europe-west1
#   KB_MAX_DISTANCE=0.45
firebase deploy --only functions,firestore:indexes,firestore:rules
npm run kb:upload
```

This needs the Blaze plan (Cloud Functions, Vertex AI). On a Spark project the app still works:
the search fails and Lumi uses the on-phone library.

## Tuning

`KB_MAX_DISTANCE` (function parameter, default 0.45) is the cosine distance beyond which a
passage does not count as a match. Lower it if Lumi cites passages that are off topic. Raise it if
good questions find nothing.
