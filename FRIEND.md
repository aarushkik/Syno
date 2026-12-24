# For the person connecting the real AIs

The website is finished on its side and works with a fake AI. Your job is to replace the fake one.

## Your files

- `lib/providers/openrouter.ts` (new): your provider
- `lib/providers/index.ts`: change `getProvider()` to return it
- `lib/models/details.ts`: add your models' prices and strengths (shared file)
- Any new sign-in or account routes you need under `app/api/`

Please don't change `lib/contract.ts`, `lib/packer/`, `lib/app/`, or `components/` without agreeing on it first.

## Replace the fake AI

1. Write a class or object that implements `Provider` from `lib/providers/types.ts`:

   ```ts
   import type { Provider } from "./types";

   export function createOpenRouterProvider(apiKey: string): Provider {
     return {
       async listModels() { /* ModelInfo[] */ },
       async getStatus() { /* Status */ },
       async *chat(request, signal) { /* yield ChatEvents */ },
     };
   }
   ```

2. Return it from `getProvider()` in `lib/providers/index.ts`. Right now it returns the demo, or nothing when `SYNTAVI_DEMO=off`. Keep `getFakeProvider()`, because the error menu and tests use it.
3. Add each model to `lib/models/details.ts`:

   ```ts
   "company/model-id": { strength: 3, inputPrice: 2, outputPrice: 8, goodAt: ["code"] },
   ```

   Prices are US dollars per million tokens, and the id must match `/api/models`. A paid model without an entry shows "Price unknown" and is blocked while someone has a spending limit on. Free models need no entry.
4. Copy `.env.example` to `.env.local` and put the key there.

The API routes already check input, turn your events into lines, and handle cancelling. `getProvider()` takes no user yet. If each person connects their own account, you will need to pass in who is asking.

## The contract

`GET /api/models`

```json
[{ "id": "demo/quick", "name": "Demo Quick", "provider": "Demo Company A", "contextTokens": 32000, "free": true }]
```

`GET /api/status`. Use `null` when you don't know a number, never 0. The site shows "unknown".

```json
{ "connected": true, "messagesLeft": null, "dailyLimit": 50 }
```

`POST /api/chat`

```json
{
  "chatId": "c1", "requestId": "r1", "modelId": "demo/quick",
  "messages": [{ "role": "system", "content": "..." }, { "role": "user", "content": "Hi" }],
  "maxOutputTokens": 1500
}
```

The answer is one JSON event per line, ending with exactly one `done` or `error`:

```
{"type":"text","text":"Hel"}
{"type":"text","text":"lo"}
{"type":"done","modelId":"demo/quick","inputTokens":12,"outputTokens":2}
```

```
{"type":"error","code":"rate_limit","message":"Slow down","retryAfterSeconds":20}
```

| Code | Use it when | The site offers |
| --- | --- | --- |
| `daily_limit` | Today's messages are used up | Another model |
| `rate_limit` | Too many in a short time | Try again, another model |
| `not_connected` | No account, or the key is wrong | Try again |
| `too_long` | The request is too big for the model | Try again, a bigger model |
| `model_down` | The model is missing or failing | Try again, another model |
| `refused` | The model or a filter declined | Nothing, only advice |
| `network` | Your server couldn't reach the AI | Try again |
| `unknown` | Anything else | Try again |

## Rules

- **One `chat()` call makes exactly one AI request.** Never retry or change models by yourself. Failed tries can count toward the daily limit.
- When `signal` aborts, cancel the AI request. Passing `signal` to `fetch` does this.
- Report `inputTokens` and `outputTokens` in `done` when the company gives them. Costs and the Usage page then use the real numbers.
- Leave out `inputTokens` and `outputTokens` if you don't know them.
- Token sizes from the website are guesses (characters divided by 4). Japanese, Chinese, and similar text can be several times bigger, so a request may really be too long. Return `too_long` when that happens.
- `messages` can have `system` messages in the middle (notes about left-out messages) and two `user` messages in a row (background, then the question). Send them in the same order.
- The site shows its own words for each error.
- The model list groups models by `provider`, so spell each company's name the same way every time.
- Your `message` still reaches the browser, so never put a key in it.

## Keep keys on the server

- Read keys only in files under `lib/providers/` or `app/api/`, with `process.env`.
- Never start a key's name with `NEXT_PUBLIC_`. That puts it in the browser.
- Never log keys or message text.
- `.env.local` is ignored by git. Never put a real value in `.env.example`.

## Test yours

```sh
npm run test:provider
```

This runs the contract checks in `tests/conformance.ts` on whatever `getProvider()` returns, reading `.env.local`. With a real AI it uses **2 real messages** each time. It checks the model list, the status, a normal answer, and cancelling. It can't check your error codes, so test those yourself.

Then run `npm test`, `npm run test:browser`, and `npm run build`. The browser tests expect the fake AI, so run them with `getProvider()` set back to it.
