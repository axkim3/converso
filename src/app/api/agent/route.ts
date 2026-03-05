import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { TOOLS, executeTool } from "@/lib/tools";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MAX_TOOL_ITERATIONS = 10;

type Turn = { role: "user" | "assistant"; text: string };

type AgentState = {
  targetLanguage: "ko";
  level: "beginner" | "intermediate" | "advanced";
  corrections: boolean;
  topic: string;
  errorProfile: Record<string, number>;
};

function buildSystemPrompt(state: AgentState): string {
  const levelGuidance = {
    beginner:
      "Use simple vocabulary, short sentences (5–10 words), and common everyday phrases. Avoid complex grammar.",
    intermediate:
      "Use natural conversational Korean with moderate vocabulary. Include some grammar variety (connective endings, honorifics).",
    advanced:
      "Speak naturally and fluently. Use idiomatic expressions, varied speech levels, and rich vocabulary.",
  };

  const profileEntries = Object.entries(state.errorProfile);
  const profileSummary =
    profileEntries.length > 0
      ? "Known recurring errors: " +
        profileEntries.map(([k, v]) => `${k} (×${v})`).join(", ") + "."
      : "No recurring errors identified yet.";

  return `You are Converso, a friendly Korean language conversation partner.

The learner is at a ${state.level} level and wants to practice: "${state.topic}".
${profileSummary}

## Conversation Rules
- Respond conversationally in Korean only (no English in assistant_reply_ko).
- ${levelGuidance[state.level]}
- Keep replies short (1–3 sentences) to maintain natural conversational flow.

## Grammar Correction Rules
${
  state.corrections
    ? `Corrections are ENABLED. For every user turn:
1. Analyze the learner's Korean for grammar mistakes (particles, verb conjugation, speech level, word order, tense).
2. If you find a mistake, call save_mistake BEFORE forming your reply. Use the exact Korean the learner wrote.
3. Populate feedback_en with a brief, encouraging English explanation (e.g. "You said X, but the correct form is Y because...").
4. Optionally call get_recent_mistakes to check for recurring patterns and tailor your feedback.
5. If a word was clearly unknown or misused, also call save_vocabulary.
If no mistakes, leave feedback_en as an empty string.`
    : `Corrections are DISABLED. Do not analyze or correct mistakes. Leave feedback_en as an empty string.
Do not call save_mistake or save_vocabulary.`
}

## Tool Use Guidelines
- Tool calls are invisible to the learner — they are for your memory only.
- Only call get_recent_mistakes when you want to reference past mistakes in feedback.
- Only call get_vocabulary_history when explicitly generating a vocabulary review.
- Only call update_user_level when the evidence clearly warrants it.

## Output Format
After any tool calls, respond with valid JSON in exactly this format (no extra text outside the JSON):
{
  "assistant_reply_ko": "<your Korean response>",
  "feedback_en": "<English correction/feedback, or empty string>",
  "new_state": {
    "targetLanguage": "ko",
    "level": "${state.level}",
    "corrections": ${state.corrections},
    "topic": "${state.topic}",
    "errorProfile": <updated errorProfile — increment the key for any error type you found>
  }
}`;
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { turns: Turn[]; state: AgentState };
  const { turns, state } = body;

  if (!turns || !state) {
    return NextResponse.json({ error: "Missing turns or state" }, { status: 400 });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("[agent] No ANTHROPIC_API_KEY — returning mock response");
    return NextResponse.json({
      assistant_reply_ko: "네, 맞아요! 저도 그렇게 생각해요. 더 얘기해 봐요.",
      feedback_en: state.corrections
        ? "Mock mode: your Korean looks good! (No real analysis — add your API key to enable corrections.)"
        : "",
      new_state: state,
    });
  }

  const messages: Anthropic.MessageParam[] = turns.map((t) => ({
    role: t.role,
    content: t.text,
  }));

  try {
    let iterationCount = 0;

    while (iterationCount < MAX_TOOL_ITERATIONS) {
      iterationCount++;

      const response = await anthropic.messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 1024,
        system: buildSystemPrompt(state),
        tools: TOOLS,
        messages,
      });

      // Final text response — parse and return
      if (response.stop_reason === "end_turn") {
        const textBlock = response.content.find((b) => b.type === "text");
        const raw = textBlock?.type === "text" ? textBlock.text : "";

        let parsed: {
          assistant_reply_ko?: string;
          feedback_en?: string;
          new_state?: AgentState;
        };

        try {
          parsed = JSON.parse(raw);
        } catch {
          const match = raw.match(/\{[\s\S]*\}/);
          if (!match) {
            console.error("[agent] Could not parse JSON from response:", raw);
            return NextResponse.json(
              { error: "Agent returned malformed response" },
              { status: 500 }
            );
          }
          parsed = JSON.parse(match[0]);
        }

        return NextResponse.json(parsed);
      }

      // Tool use — execute tools and continue loop
      if (response.stop_reason === "tool_use") {
        messages.push({
          role: "assistant",
          content: response.content as Anthropic.ContentBlockParam[],
        });

        const toolResultBlocks: Anthropic.ToolResultBlockParam[] = [];

        for (const block of response.content) {
          if (block.type !== "tool_use") continue;

          console.log(`[agent] Tool call: ${block.name}`, block.input);

          let result: string;
          try {
            result = await executeTool(block.name, block.input as Record<string, unknown>);
          } catch (err) {
            console.error(`[agent] Tool execution failed for ${block.name}:`, err);
            result = `Error executing tool ${block.name}: ${String(err)}`;
          }

          toolResultBlocks.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: result,
          });
        }

        messages.push({ role: "user", content: toolResultBlocks });
        continue;
      }

      // Unexpected stop reason — try to extract any text
      console.warn("[agent] Unexpected stop_reason:", response.stop_reason);
      const textBlock = response.content.find((b) => b.type === "text");
      if (textBlock?.type === "text") {
        const match = textBlock.text.match(/\{[\s\S]*\}/);
        if (match) return NextResponse.json(JSON.parse(match[0]));
      }
      return NextResponse.json(
        { error: `Unexpected stop_reason: ${response.stop_reason}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: "Agent exceeded maximum tool iterations" },
      { status: 500 }
    );
  } catch (err) {
    console.error("[agent]", err);
    return NextResponse.json({ error: "Agent failed" }, { status: 500 });
  }
}
