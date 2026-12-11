# Using jev-utilities

The one Jev (TypeSafe's "System One" decision model) client. Jev returns one of your labels with
a probability and a confidence; below the threshold it returns `label: null` with
`needsReview: true` rather than guessing. Use this for categorizing, not a model call. Never write
another Jev HTTP client.

## Python, or any language other than TypeScript: the command

```
jev-categorize --categories cats.json --input items.json --output results.json \
  [--min-confidence 0.6] [--concurrency 8] [--env-file /path/to/.env] [--dry-run]
```

- `cats.json`: `{"question": "...", "categories": {"label": "what this label means"}, "minConfidence": 0.6}`
- `items.json`: `[{"id": 1, "state": "text or object"}]`; ids are unique.
- Output, one per item in order: `{"id", "label" (null if unsure), "suggestion", "confidence",
  "probabilities", "needsReview"}`. A failed item has `"error"` and is never dropped.
- Exit 0 ok (including items flagged for review), 1 bad usage or input, 2 every item failed.
- The key is `TYPESAFE_API_KEY`. Pass the env file's path with `--env-file`, and never read the file.
- Installed at `~/.local/bin/jev-categorize` by `./install.sh`.

Run it with `subprocess.run([...], check=False)`, using temp files for the input and output.

## TypeScript: the library

```json
"dependencies": { "jev-utilities": "file:/Users/jade/Developer/jev-utilities" }
```

Use an absolute path: `file:../jev-utilities` breaks inside Klod worktrees. `main` is `dist/`, which is
gitignored, so run `npm run build` in jev-utilities after changing it.

```ts
import { JevClient, categorize, parseSpec, parseItems } from 'jev-utilities';
const client = new JevClient(process.env.TYPESAFE_API_KEY!, { model: 'jev-latest' });
const { results, costUsd } = await categorize(client, spec, items, { minConfidence: 0.6 });
```

`JevClient.systemOne()` takes multi-question calls. 429s and 5xx errors are retried with backoff.

## Rules

- `state` goes to TypeSafe's API. Send the excerpt the decision needs, not a whole record. Run
  outside text through quarantine's `strip_invisible` first.
- Tests never call the real API: stub `fetch` or the subprocess.
- `--dry-run` shows the request and estimated cost without sending anything.

More: `README.md` in this repo.
