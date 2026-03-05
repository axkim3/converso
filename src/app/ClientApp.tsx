"use client";
import React, { useMemo, useRef, useState } from "react";

type Turn = { role: "user" | "assistant"; text: string };

type AgentState = {
  targetLanguage: "ko";
  level: "beginner" | "intermediate" | "advanced";
  corrections: boolean;
  topic: string;
  errorProfile: Record<string, number>;
};


const styles: Record<string, React.CSSProperties> = {
  page: {
    maxWidth: 980,
    margin: "32px auto",
    padding: 16,
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  h1: { fontSize: 26, margin: 0, lineHeight: 1.2 },
  badge: {
    border: "1px solid #e5e5e5",
    borderRadius: 999,
    padding: "6px 10px",
    fontSize: 13,
    opacity: 0.9,
  },
  controls: {
    border: "1px solid #eee",
    borderRadius: 14,
    padding: 12,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  row: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" },
  label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13 },
  input: {
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid #ddd",
    minWidth: 220,
  },
  select: {
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid #ddd",
    minWidth: 180,
    background: "white",
  },
  talkButton: {
    padding: "14px 16px",
    borderRadius: 14,
    border: "1px solid #ddd",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 15,
    userSelect: "none",
  },
  talkButtonActive: {
    border: "1px solid #999",
    transform: "scale(0.99)",
  },
  secondaryButton: {
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid #ddd",
    background: "white",
    cursor: "pointer",
    width: 120,
  },
  audioCard: {
    border: "1px solid #eee",
    borderRadius: 14,
    padding: 12,
  },
  helpText: { margin: "8px 0 0", fontSize: 13, opacity: 0.7 },
  grid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 },
  card: { border: "1px solid #eee", borderRadius: 14, padding: 12 },
  h2: { fontSize: 16, margin: "0 0 8px" },
  h3: { fontSize: 13, margin: "0 0 6px", opacity: 0.8 },
  hr: { margin: "12px 0", border: 0, borderTop: "1px solid #eee" },
  mono: { whiteSpace: "pre-wrap", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" },
  turn: { padding: 10, borderRadius: 12, border: "1px solid #f0f0f0" },
  turnUser: { background: "#fafafa" },
  turnAssistant: { background: "#f7f7ff" },
  footer: { padding: 8, fontSize: 13 },
};

export default function ClientApp() {
  const [isRecording, setIsRecording] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "recording" | "stt" | "thinking" | "tts" | "playing" | "error"
  >("idle");

  const [transcript, setTranscript] = useState("");
  const [assistantText, setAssistantText] = useState("");
  const [feedback, setFeedback] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);

  const [agentState, setAgentState] = useState<AgentState>({
    targetLanguage: "ko",
    level: "beginner",
    corrections: true,
    topic: "casual conversation",
    errorProfile: {},
  });


  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const canRecord = useMemo(
    () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
    []
  );

  function uiStatusLabel(s: typeof status) {
    switch (s) {
      case "idle":
        return "Ready";
      case "recording":
        return "Recording…";
      case "stt":
        return "Transcribing…";
      case "thinking":
        return "Thinking…";
      case "tts":
        return "Generating speech…";
      case "playing":
        return "Playing…";
      case "error":
        return "Error";
    }
  }

  async function startRecording() {
    if (!canRecord) return;

    // If audio is playing, pause so the user can "barge in"
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }

    setTranscript("");
    setAssistantText("");
    setFeedback("");

    try {
      setStatus("recording");
      setIsRecording(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      chunksRef.current = [];

      // Most browsers support audio/webm; this is fine for an MVP
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        try {
          // stop mic tracks
          stream.getTracks().forEach((t) => t.stop());
          streamRef.current = null;

          const blob = new Blob(chunksRef.current, { type: "audio/webm" });
          await runPipeline(blob);
        } catch (err) {
          console.error(err);
          setStatus("error");
          setFeedback("Pipeline failed after recording.");
        } finally {
          setIsRecording(false);
        }
      };

      recorder.start();
    } catch (err) {
      console.error(err);
      setStatus("error");
      setIsRecording(false);
      setFeedback("Could not access microphone. Check browser permissions.");
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    setIsRecording(false);
    setStatus("stt");

    // This triggers recorder.onstop -> runPipeline
    try {
      recorder.stop();
    } catch (err) {
      console.error(err);
      setStatus("error");
      setFeedback("Failed to stop recording.");
    }
  }

  async function runPipeline(audioBlob: Blob) {
    // 1) STT
    setStatus("stt");

    const sttForm = new FormData();
    sttForm.append("audio", audioBlob, "speech.webm");
    sttForm.append("language", "ko");

    const sttRes = await fetch("/api/stt", { method: "POST", body: sttForm });
    if (!sttRes.ok) {
      setStatus("error");
      setFeedback("STT failed.");
      return;
    }

    const sttJson = (await sttRes.json()) as { transcript?: string };
    const userText = (sttJson.transcript ?? "").trim();
    setTranscript(userText);

    if (!userText) {
      setStatus("idle");
      setFeedback("I didn't catch that. Try speaking a bit louder/closer to the mic.");
      return;
    }

    // Add user turn
    const nextTurns: Turn[] = [...turns, { role: "user", text: userText }];
    setTurns(nextTurns);

    // 2) Agent
    setStatus("thinking");
    const agentRes = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turns: nextTurns, state: agentState }),
    });

    if (!agentRes.ok) {
      setStatus("error");
      setFeedback("Agent failed.");
      return;
    }

    const agentJson = (await agentRes.json()) as {
      assistant_reply_ko?: string;
      feedback_en?: string;
      new_state?: AgentState;
    };

    const reply = (agentJson.assistant_reply_ko ?? "").trim();
    const fb = (agentJson.feedback_en ?? "").trim();

    setAssistantText(reply);
    setFeedback(fb);
    if (agentJson.new_state) setAgentState(agentJson.new_state);

    const withAssistant: Turn[] = [...nextTurns, { role: "assistant", text: reply }];
    setTurns(withAssistant);

    // 3) TTS
    setStatus("tts");
    const ttsRes = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: reply,
        language: "ko",
        voice: "nova",
        speed: 1.0,
      }),
    });

    if (!ttsRes.ok) {
      setStatus("error");
      setFeedback((prev) => (prev ? prev + "\n\n" : "") + "TTS failed.");
      return;
    }

    // Mock mode (no API key): skip playback
    if (!ttsRes.headers.get("content-type")?.includes("audio")) {
      setStatus("idle");
      return;
    }

    const buf = await ttsRes.arrayBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));

    if (audioRef.current) {
      audioRef.current.src = url;
      setStatus("playing");
      try {
        await audioRef.current.play();
      } catch (e) {
        console.error(e);
        setStatus("idle");
        setFeedback((prev) => (prev ? prev + "\n\n" : "") + "Could not auto-play audio.");
        return;
      }

      audioRef.current.onended = () => setStatus("idle");
    } else {
      setStatus("idle");
    }
  }

  function clearChat() {
    setTurns([]);
    setTranscript("");
    setAssistantText("");
    setFeedback("");
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <h1 style={styles.h1}>Converso</h1>
        <div style={styles.badge}>{uiStatusLabel(status)}</div>
      </header>

      <section style={styles.controls}>
        <button
          style={{
            ...styles.talkButton,
            ...(isRecording ? styles.talkButtonActive : {}),
          }}
          onMouseDown={startRecording}
          onMouseUp={stopRecording}
          onMouseLeave={() => isRecording && stopRecording()}
          onTouchStart={startRecording}
          onTouchEnd={stopRecording}
          disabled={!canRecord}
        >
          {isRecording ? "Recording… release to send" : "Hold to Talk"}
        </button>

        <button style={styles.secondaryButton} onClick={clearChat}>
          Clear chat
        </button>

        <div style={styles.row}>
          <label style={styles.label}>
            Level
            <select
              style={styles.select}
              value={agentState.level}
              onChange={(e) =>
                setAgentState((s) => ({ ...s, level: e.target.value as AgentState["level"] }))
              }
            >
              <option value="beginner">beginner</option>
              <option value="intermediate">intermediate</option>
              <option value="advanced">advanced</option>
            </select>
          </label>

          <label style={{ ...styles.label, flexDirection: "row", gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={agentState.corrections}
              onChange={(e) => setAgentState((s) => ({ ...s, corrections: e.target.checked }))}
            />
            Corrections
          </label>
        </div>

      </section>

      <section style={styles.audioCard}>
        <audio ref={audioRef} controls style={{ width: "100%" }} />
        <p style={styles.helpText}>
          Tip: If you don't hear audio, click play manually (some browsers block autoplay).
        </p>
      </section>

      <section style={styles.grid}>
        <div style={styles.card}>
          <h2 style={styles.h2}>Transcript</h2>
          <div style={styles.mono}>{transcript || "—"}</div>
        </div>

        <div style={styles.card}>
          <h2 style={styles.h2}>Assistant (Korean)</h2>
          <div style={styles.mono}>{assistantText || "—"}</div>
          {feedback ? (
            <>
              <hr style={styles.hr} />
              <h3 style={styles.h3}>Feedback (English)</h3>
              <div style={styles.mono}>{feedback}</div>
            </>
          ) : null}
        </div>
      </section>

      <section style={styles.card}>
        <h2 style={styles.h2}>Chat History</h2>
        {turns.length === 0 ? (
          <div style={{ opacity: 0.7 }}>—</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {turns.map((t, idx) => (
              <div
                key={idx}
                style={{
                  ...styles.turn,
                  ...(t.role === "assistant" ? styles.turnAssistant : styles.turnUser),
                }}
              >
                <b style={{ textTransform: "capitalize" }}>{t.role}:</b> {t.text}
              </div>
            ))}
          </div>
        )}
      </section>

    </main>
  );
}
