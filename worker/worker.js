// Learn It! lesson builder: a tiny Cloudflare Worker that holds your Anthropic API key.
//
// The game sends only a topic, like {"topic": "How to open a savings account"}.
// This Worker writes the full prompt itself, so the key can only ever build
// Learn It! lessons. Nobody can use it as a free general-purpose chatbot.
//
// Settings (Cloudflare dashboard > your Worker > Settings > Variables and Secrets):
//   ANTHROPIC_API_KEY  (Secret)    your key from the Claude Console
//   ALLOWED_ORIGIN     (Variable)  your site, like https://yourname.github.io
//   HOURLY_LIMIT       (Variable)  optional, lessons per visitor per hour (default 10)

const MODEL = "claude-haiku-5-5";
const MAX_TOPIC = 140;

// Best-effort per-visitor limit. It resets whenever Cloudflare starts a fresh
// copy of the Worker, so also set a monthly spend limit in the Claude Console.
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

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGIN || "").trim();
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": allowed || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    const reply = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json" } });

    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
    if (allowed && origin !== allowed) return reply({ error: "forbidden" }, 403);

    // Per-visitor hourly limit
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const limit = parseInt(env.HOURLY_LIMIT || "10", 10);
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 3600000);
    if (recent.length >= limit) return reply({ error: "rate_limited" }, 429);
    recent.push(now);
    hits.set(ip, recent);

    let topic = "";
    try { topic = String((await request.json()).topic || "").trim(); } catch (e) {}
    if (topic.length < 2 || topic.length > MAX_TOPIC) return reply({ error: "bad_topic" }, 400);

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2026-10-21",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        messages: [{ role: "user", content: buildPrompt(topic) }],
      }),
    });

    if (res.status === 429 || res.status === 529) return reply({ error: "rate_limited" }, 429);
    if (!res.ok) return reply({ error: "upstream_error" }, 502);

    const data = await res.json();
    if (data.stop_reason === "refusal") return reply({ error: "refused" }, 200);

    // Newer models can return a reasoning block first, so read the text blocks only.
    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    const lesson = parseLesson(text);
    if (!lesson) return reply({ error: "invalid_json" }, 200);
    return reply({ lesson });
  },
};
