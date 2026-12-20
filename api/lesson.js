// Learn It! lesson builder (a Vercel Function).
//
// The game sends only a topic, like {"topic": "How to open a savings account"}.
// This function writes the full prompt itself, so your API key can only ever
// build Learn It! lessons. Nobody can use it as a free general-purpose chatbot.
//
// Settings (Vercel > your project > Settings > Environment Variables):
//   ANTHROPIC_API_KEY  your key from the Claude Console (required)
//   HOURLY_LIMIT       lessons per visitor per hour (optional, default 10)
// After adding or changing a variable, redeploy so it takes effect.

const MODEL = "claude-haiku-5-5";
const MAX_TOPIC = 140;

// Best-effort per-visitor limit. It resets whenever Vercel starts a fresh
// copy of the function, so also set a monthly spend limit in the Claude Console.
const hits = new Map();

function buildPrompt(topic) {
  return "You are writing ONE short lesson for a life-skills game called \"Learn It!\" that teaches real-life skills.\n\n" +
    "The player typed this topic they want to learn:\n\"" + topic + "\"\n\n" +
    "Write it in clear, simple, friendly language that anyone can follow, so it works for someone learning the basics. Writing rules:\n" +
    "- Each slide covers ONE idea in 2 or 3 short, complete sentences. No lists inside slides.\n" +
    "- Common, everyday words. If you use a technical or uncommon word, explain it in plain words right after.\n" +
    "- Be exact. Do not use vague words like may, might, could, some, many, often, usually, or sometimes. When something differs from place to place, state the common case plainly, then say exactly how the reader can check their own.\n" +
    "- Teach the real, correct steps and facts, including the exact words to say when that helps.\n" +
    "- Never use em dashes. Never use the word \"stuff\". Say \"pass away\" instead of \"die\".\n" +
    "- Warm and respectful. Never talk down to the reader. Keep it safe and appropriate.\n\n" +
    "If the topic is unsafe, harmful, hateful, or not a real thing a person can learn to do, reply with ONLY this JSON:\n" +
    "{\"ok\":false,\"reason\":\"<one kind, simple sentence suggesting they try a different topic>\"}\n\n" +
    "Otherwise reply with ONLY a JSON object in EXACTLY this shape (no extra text):\n" +
    "{\n" +
    "  \"ok\": true,\n" +
    "  \"title\": \"a clear lesson name, like 'How to ...'\",\n" +
    "  \"short\": \"a 2 to 3 word label for a small card\",\n" +
    "  \"blurb\": \"one short friendly sentence\",\n" +
    "  \"slides\": [ {\"title\":\"short title\",\"body\":\"2 or 3 short sentences about one idea\"} ],\n" +
    "  \"questions\": [ {\"q\":\"a question\",\"options\":[\"choice a\",\"choice b\",\"choice c\"],\"answer\":0,\"why\":\"one short sentence\"} ]\n" +
    "}\n\n" +
    "Make EXACTLY 6 slides and EXACTLY 14 questions.\n" +
    "Question rules: 3 choices each; exactly one is correct; \"answer\" is the position of the correct choice counting from 0; move the correct choice around; no repeated choices; make the wrong choices fun and a little silly; keep everything in clear, simple language.\n" +
    "Reply with only the JSON.";
}

// Pull the JSON object out of the reply, even if it is wrapped in a code fence.
function parseLesson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch (e) { return null; }
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// The game and landing page ask this first, to know whether to show "Learn anything".
export function GET() {
  return json({ ready: !!process.env.ANTHROPIC_API_KEY });
}

export async function POST(request) {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "not_configured" }, 503);

  // Only answer this site's own pages.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return json({ error: "forbidden" }, 403);

  // Per-visitor hourly limit
  const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const limit = parseInt(process.env.HOURLY_LIMIT || "10", 10);
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  if (recent.length >= limit) return json({ error: "rate_limited" }, 429);
  recent.push(now);
  hits.set(ip, recent);

  let topic = "";
  try { topic = String((await request.json()).topic || "").trim(); } catch (e) {}
  if (topic.length < 2 || topic.length > MAX_TOPIC) return json({ error: "bad_topic" }, 400);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2026-10-21",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 16000,
      messages: [{ role: "user", content: buildPrompt(topic) }],
    }),
  });

  if (res.status === 429 || res.status === 529) return json({ error: "rate_limited" }, 429);
  if (!res.ok) return json({ error: "upstream_error" }, 502);

  const data = await res.json();
  if (data.stop_reason === "refusal") return json({ error: "refused" });

  // Newer models can return a reasoning block first, so read the text blocks only.
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  const lesson = parseLesson(text);
  if (!lesson) return json({ error: "invalid_json" });
  return json({ lesson });
}
