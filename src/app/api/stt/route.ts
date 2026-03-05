import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const audio = formData.get("audio") as File | null;
  const language = (formData.get("language") as string) ?? "ko";

  if (!audio) {
    return NextResponse.json({ error: "No audio provided" }, { status: 400 });
  }

  if (!process.env.OPENAI_API_KEY) {
    console.warn("[stt] No OPENAI_API_KEY — returning mock transcript");
    return NextResponse.json({ transcript: "안녕하세요! 오늘 날씨가 정말 좋네요." });
  }

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  try {
    const transcription = await openai.audio.transcriptions.create({
      model: "whisper-1",
      file: audio,
      language,
      // Bias Whisper toward preserving learner errors verbatim.
      // The prompt acts as a "previous transcript" — loading it with broken Korean
      // makes Whisper treat those patterns as expected rather than autocorrecting them.
      // Covers common learner mistakes: wrong particles, mixed speech levels,
      // unnatural word order, missing conjugation endings, and vocabulary errors.
      prompt:
        "나는 어제 학교에 갔어요. 저 밥을 먹었어 어제. " +
        "오늘 날씨 좋아요. 저는 한국어 배우고 있어. " +
        "나 지금 공부 합니다. 저 친구한테 이야기 했어요. " +
        "어, 그거 맞아요? 나는 피곤 해요. 저 영화 봤습니다 어제. " +
        "나는 사과 먹고 싶어요. 저는 집에 가고 했어요. " +
        "제가 틀렸어요. 실수 많이 해요.",
      temperature: 0,
    });

    return NextResponse.json({ transcript: transcription.text });
  } catch (err) {
    console.error("[stt]", err);
    return NextResponse.json({ error: "Transcription failed" }, { status: 500 });
  }
}
