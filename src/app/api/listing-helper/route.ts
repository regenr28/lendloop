import { auth } from "@clerk/nextjs/server";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { z } from "zod";
import { CATEGORIES } from "@/lib/labels";

/**
 * Optional AI helper for the "List a tool" form (Amazon Bedrock).
 * - Off unless AWS_REGION and BEDROCK_MODEL_ID are set (AWS credentials come from the
 *   standard AWS provider chain: env vars, profile or an IAM role. Never from code.)
 * - Signed-in users only, rate limited, and only the tool name is sent to the model.
 * - The model's answer is validated with zod and clamped to our own categories.
 * - Nothing the user typed is logged.
 */

const region = process.env.AWS_REGION;
const modelId = process.env.BEDROCK_MODEL_ID;
const enabled = Boolean(region && modelId);

const Input = z.object({ name: z.string().trim().min(2).max(60) });
const Output = z.object({
  category: z.enum(CATEGORIES as [string, ...string[]]),
  description: z.string().trim().min(10).max(400),
  includedItems: z.string().trim().max(200).optional().default(""),
});

// Simple per-user limit. Fine for one server; use a shared store (e.g. Redis) when scaled out.
const WINDOW_MS = 60 * 60 * 1000;
const LIMIT = 10;
const hits = new Map<string, number[]>();
function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(userId, recent);
    return false;
  }
  recent.push(now);
  hits.set(userId, recent);
  return true;
}

let client: BedrockRuntimeClient | null = null;

const SYSTEM = `You help neighbors list a tool they are lending on a community lending board.
Given only a tool name, reply with JSON and nothing else, in this exact shape:
{"category": one of ${JSON.stringify(CATEGORIES)}, "description": "one or two plain, friendly sentences (max 300 characters) on what it's good for and one practical tip", "includedItems": "typical accessories, or empty string"}
Do not invent brand names, prices, people or places. If the input is not a tool, use category "other" and a neutral description.`;

export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ enabled: false }, { status: 401 });
  return Response.json({ enabled });
}

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!enabled) return Response.json({ error: "The AI helper isn't turned on." }, { status: 501 });
  if (!allow(userId)) return Response.json({ error: "You've used the helper a lot this hour. Please fill it in yourself for now." }, { status: 429 });

  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > 1024) return Response.json({ error: "That's too long." }, { status: 413 });
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please type a tool name first (2 to 60 characters)." }, { status: 400 });

  try {
    client ??= new BedrockRuntimeClient({ region });
    const res = await client.send(
      new ConverseCommand({
        modelId,
        system: [{ text: SYSTEM }],
        messages: [{ role: "user", content: [{ text: `Tool name: ${JSON.stringify(parsed.data.name)}` }] }],
        inferenceConfig: { maxTokens: 300, temperature: 0.3 },
      }),
      { abortSignal: AbortSignal.timeout(10_000) },
    );
    const text = res.output?.message?.content?.find((c) => "text" in c && c.text)?.text ?? "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    const out = Output.safeParse(JSON.parse(json));
    if (!out.success) throw new Error("invalid_model_output");
    return Response.json(out.data);
  } catch (e) {
    // Log the error type only, never the user's input or the model's text.
    console.error(JSON.stringify({ msg: "listing_helper_failed", error: e instanceof Error ? e.name : "unknown" }));
    return Response.json({ error: "The helper couldn't make a suggestion. Please fill it in yourself." }, { status: 502 });
  }
}
