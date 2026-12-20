# Learn It!

A free, friendly game that teaches everyday life skills, one short lesson at a time.

- `index.html`: the landing page
- `app/`: the game (can be added to an iPhone Home Screen)
- `sw.js`: offline support, so the game opens with no internet after the first visit
- `api/lesson.js`: the "Learn anything" lesson builder (a Vercel Function)

## Hosting on Vercel

The site is a plain static site plus one function. There is no build step.

1. Deploy this folder to Vercel. Leave Framework set to "Other".
2. The 12 built-in lessons work right away.

## Turning on "Learn anything"

"Learn anything" stays hidden until the lesson builder has a key.

1. Get an API key from the Claude Console.
2. In Vercel, open the project, then Settings, then Environment Variables.
3. Add `ANTHROPIC_API_KEY` with your key, for Production.
4. Redeploy. The "Learn anything" card, section and tile appear on their own.

Optional: add `HOURLY_LIMIT` to change how many lessons one visitor can build per hour (default 10).

Set a monthly spend limit in the Claude Console too. Each lesson uses Claude Haiku 5.5 and costs well under a cent.

To turn "Learn anything" off for good, set `learnApi` to `""` in `app/config.js`.

The key lives only in Vercel. It is never sent to the browser.
