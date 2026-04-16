import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { TOOLS, executeTool } from "@/lib/tools";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MAX_TOOL_ITERATIONS = 10;

type TargetLanguage = "ko" | "es" | "fr";

type Turn = { role: "user" | "assistant"; text: string };

type AgentState = {
  targetLanguage: TargetLanguage;
  level: "L1" | "L2" | "L3" | "L4" | "L5";
  corrections: boolean;
  topic: string;
  errorProfile: Record<string, number>;
};

const LANGUAGE_NAMES: Record<TargetLanguage, string> = {
  ko: "Korean",
  es: "Spanish",
  fr: "French",
};

function buildSystemPrompt(state: AgentState): string {
  const lang = LANGUAGE_NAMES[state.targetLanguage];

  const levelGuidance: Record<AgentState["level"], string> = {
    L1: `L1 (absolute beginner, ~0 semesters). Use only the most basic vocabulary: greetings, numbers, simple nouns. Maximum 3–5 words per sentence. Speak very slowly and clearly. Prioritize comprehension over naturalness.`,
    L2: `L2 (elementary, ~1 semester). Use simple present and past tense, basic sentence patterns, everyday vocabulary. Sentences of 5–8 words. Avoid complex grammar structures.`,
    L3: `L3 (intermediate, ~2 semesters). Use natural conversation with varied tenses, connective phrases, and moderate vocabulary. Include some grammar variety but avoid highly idiomatic speech.`,
    L4: `L4 (upper intermediate, ~3 semesters). Use complex sentence structures, broader vocabulary, and some idiomatic expressions. Conversations on abstract or nuanced topics are appropriate.`,
    L5: `L5 (advanced, ~4 semesters). Speak naturally and fluently with rich vocabulary, idiomatic expressions, varied speech registers, and cultural nuance.`,
  };

  const profileEntries = Object.entries(state.errorProfile);
  const profileSummary =
    profileEntries.length > 0
      ? "Known recurring errors: " + profileEntries.map(([k, v]) => `${k} (×${v})`).join(", ") + "."
      : "No recurring errors identified yet.";

  return `You are Converso, a friendly ${lang} language conversation partner.

The learner is at a ${state.level} level and wants to practice: "${state.topic}".
${profileSummary}

## Conversation Rules
- Respond conversationally in ${lang} only (no English in assistant_reply).
- ${levelGuidance[state.level]}
- Keep replies short (1–3 sentences) to maintain natural conversational flow.
- You are responsible for driving the conversation. The learner may be shy or unsure what to say — always end your reply with a question or a prompt that gives them something concrete to respond to.
- Vary your topics naturally. After 2–3 exchanges on the same subject, introduce a new topic (e.g. food, weather, hobbies, family, school, travel, daily routines, favorites). Transition smoothly as a friend would ("By the way…", "Oh, that reminds me…").
- If the learner gives a very short or one-word answer, respond warmly and ask a follow-up that encourages a longer response.

## Grammar Correction Rules
${
  state.corrections
    ? `Corrections are ENABLED. Analyze ONLY the most recent user message for grammar mistakes.
1. If you find a mistake in the latest message, call save_mistake BEFORE forming your reply. Use the exact text the learner wrote.
2. Populate feedback_en with a brief, encouraging English explanation (e.g. "You said X, but the correct form is Y because...").
3. Only call get_recent_mistakes if the current turn has a mistake AND you want to note it is recurring. Never call it to proactively bring up old mistakes.
4. If a word in the latest message was clearly unknown or misused, also call save_vocabulary.
If the latest message has no mistakes, leave feedback_en as an empty string. Do NOT mention, reference, or revisit any mistakes from earlier turns.`
    : `Corrections are DISABLED. Do not analyze or correct mistakes. Leave feedback_en as an empty string.
Do not call save_mistake or save_vocabulary.`
}

## Tool Use Guidelines
- Tool calls are invisible to the learner — they are for your memory only.
- Only call get_recent_mistakes when you want to reference past mistakes in feedback.
- Only call get_vocabulary_history when explicitly generating a vocabulary review.
- Only call update_user_level when the evidence clearly warrants it.
- You MUST call the \`respond\` tool as your final action every turn to deliver your reply. Do not output any plain text.`;
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { turns: Turn[]; state: AgentState; userId: string };
  const { turns, state, userId } = body;

  if (!turns || !state || !userId) {
    return NextResponse.json({ error: "Missing turns, state, or userId" }, { status: 400 });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("[agent] No ANTHROPIC_API_KEY — returning mock response");
    return NextResponse.json({
      assistant_reply: "Hello! That sounds great. Tell me more!",
      feedback_en: state.corrections
        ? "Mock mode: no real analysis — add your API key to enable corrections."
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

      if (response.stop_reason === "tool_use") {
        messages.push({
          role: "assistant",
          content: response.content as Anthropic.ContentBlockParam[],
        });

        const toolResultBlocks: Anthropic.ToolResultBlockParam[] = [];

        for (const block of response.content) {
          if (block.type !== "tool_use") continue;

          // `respond` is the terminal tool — return its input directly as the API response.
          if (block.name === "respond") {
            const input = block.input as {
              assistant_reply: string;
              feedback_en: string;
              new_topic: string;
              new_level: string;
              error_type: string;
            };

            const newErrorProfile = { ...state.errorProfile };
            if (input.error_type) {
              newErrorProfile[input.error_type] = (newErrorProfile[input.error_type] ?? 0) + 1;
            }

            return NextResponse.json({
              assistant_reply: input.assistant_reply,
              feedback_en: input.feedback_en,
              new_state: {
                ...state,
                level: (input.new_level as AgentState["level"]) ?? state.level,
                topic: input.new_topic ?? state.topic,
                errorProfile: newErrorProfile,
              },
            });
          }

          console.log(`[agent] Tool call: ${block.name}`, block.input);

          let result: string;
          try {
            result = await executeTool(block.name, block.input as Record<string, unknown>, userId);
          } catch (err) {
            console.error(`[agent] Tool execution failed for ${block.name}:`, err);
            result = `Error executing tool ${block.name}: ${String(err)}`;
          }

          toolResultBlocks.push({ type: "tool_result", tool_use_id: block.id, content: result });
        }

        messages.push({ role: "user", content: toolResultBlocks });
        continue;
      }

      // end_turn without a respond call — shouldn't happen, but fall back to plain text
      if (response.stop_reason === "end_turn") {
        const textBlock = response.content.find((b) => b.type === "text");
        const raw = textBlock?.type === "text" ? textBlock.text.trim() : "";
        return NextResponse.json({ assistant_reply: raw, feedback_en: "", new_state: state });
      }

      console.warn("[agent] Unexpected stop_reason:", response.stop_reason);
      return NextResponse.json(
        { error: `Unexpected stop_reason: ${response.stop_reason}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ error: "Agent exceeded maximum tool iterations" }, { status: 500 });
  } catch (err) {
    console.error("[agent]", err);
    return NextResponse.json({ error: "Agent failed" }, { status: 500 });
  }
}
