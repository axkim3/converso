import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

// Learner-error prompts per language.
// Whisper treats the prompt as "previous transcript" — loading it with
// intentionally imperfect speech biases the model to preserve learner errors
// verbatim rather than normalizing them to correct forms.
const LEARNER_PROMPTS: Record<string, string> = {
  ko:
    "나는 어제 학교에 갔어요. 저 밥을 먹었어 어제. " +
    "오늘 날씨 좋아요. 저는 한국어 배우고 있어. " +
    "나 지금 공부 합니다. 저 친구한테 이야기 했어요. " +
    "어, 그거 맞아요? 나는 피곤 해요. 저는 집에 가고 했어요. " +
    "제가 틀렸어요. 실수 많이 해요.",
  es:
    "Yo fui a la escuela ayer. Yo comí el arroz ayer. " +
    "El tiempo es bueno hoy. Yo estoy aprendiendo el español. " +
    "Yo estudio ahora mismo. Yo hablé con mi amigo. " +
    "¿Eso es correcto? Yo estoy cansado. Yo fui a mi casa. " +
    "Yo hice un error. Yo hago muchos errores.",
  fr:
    "Je suis allé à l'école hier. J'ai mangé le riz hier. " +
    "Le temps est bon aujourd'hui. J'apprends le français. " +
    "J'étudie maintenant. J'ai parlé avec mon ami. " +
    "C'est correct? Je suis fatigué. Je suis allé chez moi. " +
    "J'ai fait une erreur. Je fais beaucoup des erreurs.",
};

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
  const prompt = LEARNER_PROMPTS[language] ?? LEARNER_PROMPTS.ko;

  try {
    const transcription = await openai.audio.transcriptions.create({
      model: "whisper-1",
      file: audio,
      language,
      prompt,
      temperature: 0,
    });

    return NextResponse.json({ transcript: transcription.text });
  } catch (err) {
    console.error("[stt]", err);
    return NextResponse.json({ error: "Transcription failed" }, { status: 500 });
  }
}
