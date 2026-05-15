# ADR 0010 — Structured Logging with pino

**Status:** Accepted

## Context

The original implementation used `console.log` for two startup messages. This is inadequate for a production system:

- **No structure** — free-form strings cannot be queried or filtered by log aggregators (Datadog, CloudWatch, Loki, etc.).
- **Log injection** — if a user-controlled value (account name, error message) contains a newline, it can inject fake log entries into plain-text output streams.
- **No severity levels** — `console.log` does not distinguish info, warn, and error. Operators cannot filter to actionable events.
- **No request correlation** — without per-request IDs, tracing a single request through multiple log lines in a concurrent system is manual and error-prone.

## Decision

**pino** — structured JSON logging library.

Reasons:
- Fastest Node.js logger by a significant margin (uses a worker thread for I/O; main thread serialises JSON and writes to a stream).
- Ships with TypeScript types; no `@types/pino` needed.
- `pino-http` provides Express middleware that logs each request on response finish, including method, URL, status code, response time, and a per-request `reqId`.
- JSON output is compatible with all major log aggregators out of the box.
- Newlines and special characters in values are JSON-escaped, eliminating log injection.

**pino-pretty** is included as a dev dependency for human-readable output during local development:

```bash
npm run dev:pretty   # tsx src/index.ts | pino-pretty
```

The application always emits JSON. Pretty-printing is a consumer concern, not a producer concern — this keeps production output clean and avoids the performance overhead of pino-pretty in live environments.

When running via Docker Compose locally, raw JSON lines are prefixed by the compose service name (`api-1  | `). Strip the prefix and pipe through pino-pretty to get readable output:

```bash
docker compose logs -f --no-log-prefix api | pino-pretty
```

## Log levels

| Level | Used for |
|-------|----------|
| `info` | Startup messages, successful requests (2xx/3xx) |
| `warn` | Client errors (4xx) |
| `error` | Server errors (5xx), unexpected throws |

Controlled via `LOG_LEVEL` environment variable (default: `info`). Logged at startup alongside other config values.

## What is not logged

- Request bodies or response bodies — avoids leaking PII or secrets into log streams.
- Stack traces in HTTP responses — already excluded; they appear in the structured log `err` field only.
- 4xx error details beyond status and path — client errors are the client's problem; they appear at `warn` level via pino-http.

## Consequences

- Log output changes from human-readable console lines to JSON. Developers running the server directly should use `npm run dev:pretty` or pipe to `pino-pretty` manually.
- `LOG_LEVEL=debug` enables verbose pino-http output (request headers, etc.) without code changes.
- A future persistent storage backend that uses `await` in route handlers may produce interleaved log lines for concurrent requests. The `reqId` field on each line enables correlation.
