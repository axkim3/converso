import type Anthropic from "@anthropic-ai/sdk";
import { prisma } from "./prisma";

const USER_ID = "default_user";

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "save_vocabulary",
    description:
      "Save a Korean word or phrase that the learner struggled with or asked about. " +
      "Call this when the learner misuses, asks about, or clearly doesn't know a specific word.",
    input_schema: {
      type: "object",
      properties: {
        word:    { type: "string", description: "The Korean word or phrase" },
        meaning: { type: "string", description: "English meaning or translation" },
        context: { type: "string", description: "The sentence or turn where this word appeared" },
      },
      required: ["word", "meaning", "context"],
    },
  },
  {
    name: "get_vocabulary_history",
    description:
      "Retrieve the learner's saved vocabulary list. " +
      "Call this at the start of a session or when generating a review exercise.",
    input_schema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Maximum number of words to return (default 20, max 50)",
        },
      },
      required: [],
    },
  },
  {
    name: "save_mistake",
    description:
      "Save a grammar or particle mistake the learner made. " +
      "Call this every time you detect a concrete grammar error in the learner's Korean. " +
      "mistake_type must be one of: particle_usage, verb_conjugation, honorific_level, sentence_order, tense_error, vocabulary_error, other.",
    input_schema: {
      type: "object",
      properties: {
        mistake_type: {
          type: "string",
          description:
            "Category: particle_usage | verb_conjugation | honorific_level | sentence_order | tense_error | vocabulary_error | other",
        },
        user_said:    { type: "string", description: "Exactly what the learner said in Korean" },
        correct_form: { type: "string", description: "The corrected Korean form" },
        context:      { type: "string", description: "The full sentence or conversational context" },
      },
      required: ["mistake_type", "user_said", "correct_form", "context"],
    },
  },
  {
    name: "get_recent_mistakes",
    description:
      "Retrieve recent grammar mistakes for this learner. " +
      "Call this when you want to give targeted feedback or check for recurring patterns.",
    input_schema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Number of recent mistakes to return (default 5, max 20)",
        },
      },
      required: [],
    },
  },
  {
    name: "update_user_level",
    description:
      "Update the learner's proficiency level. " +
      "Call this only when you are confident the learner has clearly outgrown or is below their current level.",
    input_schema: {
      type: "object",
      properties: {
        new_level: {
          type: "string",
          description: "New level: 'beginner' | 'intermediate' | 'advanced'",
        },
      },
      required: ["new_level"],
    },
  },
  {
    name: "get_conversation_summary",
    description:
      "Get summary stats for this learner: total vocabulary saved, total mistakes logged, current level, and mistake breakdown by type.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
];

export async function executeTool(
  toolName: string,
  toolInput: Record<string, unknown>
): Promise<string> {
  switch (toolName) {
    case "save_vocabulary": {
      const word    = toolInput.word    as string;
      const meaning = toolInput.meaning as string;
      const context = toolInput.context as string;
      await prisma.vocabulary.create({
        data: { userId: USER_ID, word, meaning, context },
      });
      return `Saved vocabulary: "${word}" (${meaning})`;
    }

    case "get_vocabulary_history": {
      const limit = Math.min(Number(toolInput.limit ?? 20), 50);
      const rows = await prisma.vocabulary.findMany({
        where:   { userId: USER_ID },
        orderBy: { createdAt: "desc" },
        take:    limit,
      });
      if (rows.length === 0) return "No vocabulary saved yet.";
      return rows
        .map((r) => `• ${r.word}: ${r.meaning} (context: ${r.context})`)
        .join("\n");
    }

    case "save_mistake": {
      const mistakeType = toolInput.mistake_type as string;
      const userSaid    = toolInput.user_said    as string;
      const correctForm = toolInput.correct_form as string;
      const context     = toolInput.context      as string;
      await prisma.mistake.create({
        data: { userId: USER_ID, mistakeType, userSaid, correctForm, context },
      });
      return `Logged mistake: [${mistakeType}] "${userSaid}" → "${correctForm}"`;
    }

    case "get_recent_mistakes": {
      const limit = Math.min(Number(toolInput.limit ?? 5), 20);
      const rows = await prisma.mistake.findMany({
        where:   { userId: USER_ID },
        orderBy: { createdAt: "desc" },
        take:    limit,
      });
      if (rows.length === 0) return "No mistakes logged yet.";
      return rows
        .map(
          (r) =>
            `• [${r.mistakeType}] Said: "${r.userSaid}" → Correct: "${r.correctForm}" (${r.context})`
        )
        .join("\n");
    }

    case "update_user_level": {
      const newLevel = toolInput.new_level as string;
      await prisma.userProfile.upsert({
        where:  { userId: USER_ID },
        update: { level: newLevel },
        create: { userId: USER_ID, level: newLevel },
      });
      return `Updated learner level to: ${newLevel}`;
    }

    case "get_conversation_summary": {
      const [vocabCount, mistakeCount, profile, byType] = await Promise.all([
        prisma.vocabulary.count({ where: { userId: USER_ID } }),
        prisma.mistake.count({ where: { userId: USER_ID } }),
        prisma.userProfile.findUnique({ where: { userId: USER_ID } }),
        prisma.mistake.groupBy({
          by:      ["mistakeType"],
          where:   { userId: USER_ID },
          _count:  { mistakeType: true },
          orderBy: { _count: { mistakeType: "desc" } },
        }),
      ]);

      const typeBreakdown = byType
        .map((b) => `  ${b.mistakeType}: ${b._count.mistakeType}`)
        .join("\n");

      return [
        `Level: ${profile?.level ?? "beginner"}`,
        `Vocabulary saved: ${vocabCount}`,
        `Total mistakes logged: ${mistakeCount}`,
        mistakeCount > 0 ? `Mistake breakdown:\n${typeBreakdown}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    }

    default:
      return `Unknown tool: ${toolName}`;
  }
}
