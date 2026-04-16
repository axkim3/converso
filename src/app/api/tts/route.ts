import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Valid OpenAI TTS voices
const VALID_VOICES = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"] as const;
type Voice = (typeof VALID_VOICES)[number];

function isValidVoice(v: string): v is Voice {
  return VALID_VOICES.includes(v as Voice);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { text, voice = "nova", speed = 1.0 } = body as {
    text?: string;
    voice?: string;
    speed?: number;
  };

  if (!text) {
    return NextResponse.json({ error: "No text provided" }, { status: 400 });
  }

  if (!process.env.OPENAI_API_KEY) {
    console.warn("[tts] No OPENAI_API_KEY — returning mock response");
    return NextResponse.json({ mock: true });
  }

  const resolvedVoice: Voice = isValidVoice(voice) ? voice : "nova";
  const clampedSpeed = Math.min(4.0, Math.max(0.25, speed));

  try {
    const mp3 = await openai.audio.speech.create({
      model: "tts-1-hd",
      voice: resolvedVoice,
      input: text,
      speed: clampedSpeed,
    });

    const buffer = Buffer.from(await mp3.arrayBuffer());

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(buffer.byteLength),
      },
    });
  } catch (err) {
    console.error("[tts]", err);
    return NextResponse.json({ error: "TTS failed" }, { status: 500 });
  }
}
