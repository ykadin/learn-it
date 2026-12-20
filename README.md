# Learn It!

Quick lessons for the real-life skills nobody taught you.

- `index.html`: the landing page
- `app/`: the game, plus its icons and home-screen settings
- `app/config.js`: the one setting to edit (the "Learn anything" Worker address)
- `worker/`: the optional lesson builder for "Learn anything"

## Put it online with GitHub Pages

1. Push this folder to the `main` branch of a public GitHub repo.
2. In the repo, open **Settings > Pages**.
3. Under "Build and deployment," set Source to **Deploy from a branch**, pick `main` and `/ (root)`, then click **Save**.
4. After about a minute, the site is live at `https://<your-username>.github.io/<repo-name>/`.

The 12 built-in lessons work with nothing else to set up.

## Turn on "Learn anything" (optional)

The "Learn anything" tile stays hidden until you finish these steps. They need an Anthropic API key, and each lesson built costs a small amount on your Anthropic account. Follow `worker/README.md`, then put your Worker's address in `app/config.js`.
