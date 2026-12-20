# Lesson builder Worker

This small Cloudflare Worker keeps your Anthropic API key secret and builds "Learn anything" lessons. The game sends only a topic. The Worker writes the full prompt itself, so nobody can use your key for anything other than Learn It! lessons.

## 1. Get an Anthropic API key

1. Sign in at console.anthropic.com (the Claude Console). This account is separate from claude.ai.
2. Add billing, then create an API key under **API Keys**.
3. Set a monthly spend limit under **Limits**, like $5. This caps what anyone can cost you.

## 2. Create the Worker (in the browser, no installs)

1. Sign in at dash.cloudflare.com and open **Workers & Pages**. The free plan is enough.
2. Click **Create**, then **Create Worker**. Name it `learn-it-lessons` and click **Deploy**.
3. Click **Edit code**, delete everything there, paste in all of `worker.js`, and click **Deploy**.

## 3. Add your settings

In the Worker, open **Settings > Variables and Secrets** and add:

| Name | Type | Value |
|---|---|---|
| `ANTHROPIC_API_KEY` | Secret | your API key |
| `ALLOWED_ORIGIN` | Text | your site's address with no path, like `https://yourname.github.io` |
| `HOURLY_LIMIT` | Text | lessons per visitor per hour, like `10` (optional) |

`ALLOWED_ORIGIN` makes the Worker answer only your site.

## 4. Point the game at it

Copy the Worker's address (it looks like `https://learn-it-lessons.<your-subdomain>.workers.dev`), and put it in `app/config.js`:

```js
window.LEARN_IT_CONFIG = {
  learnApi: "https://learn-it-lessons.<your-subdomain>.workers.dev"
};
```

Push the change. The "Learn anything" tile appears in the game, and the landing page shows the "Make your own lesson" section.

## Notes

- The Worker uses `claude-haiku-5-5`, a small, low-cost model. To change it, edit `MODEL` at the top of `worker.js`.
- The hourly limit resets when Cloudflare restarts the Worker, so the spend limit from step 1 is your real safety net.
