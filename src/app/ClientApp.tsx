"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";

type TargetLanguage = "ko" | "es" | "fr";

const LANGUAGES: Record<TargetLanguage, { name: string }> = {
  ko: { name: "Korean" },
  es: { name: "Spanish" },
  fr: { name: "French" },
};

type Profile = {
  userId: string;
  name: string;
  targetLanguage: TargetLanguage;
  level: string;
  createdAt: string;
};

type Turn = { role: "user" | "assistant"; text: string };

type AgentState = {
  targetLanguage: TargetLanguage;
  level: "L1" | "L2" | "L3" | "L4" | "L5";
  corrections: boolean;
  topic: string;
  errorProfile: Record<string, number>;
};

function buildStyles(dark: boolean) {
  const bg         = dark ? "#111111" : "#ffffff";
  const border     = dark ? "#2e2e2e" : "#eeeeee";
  const borderIn   = dark ? "#3a3a3a" : "#dddddd";
  const text       = dark ? "#e5e5e5" : "#000000";
  const subtext    = dark ? "#888888" : "rgba(0,0,0,0.6)";
  const surface    = dark ? "#1a1a1a" : "#ffffff";
  const surfaceAlt = dark ? "#222222" : "#f9f9f9";
  const turnUser   = dark ? "#1c1c2e" : "#fafafa";
  const turnAssist = dark ? "#1a1a33" : "#f7f7ff";

  return {
    root: { background: bg, minHeight: "100vh", color: text } as React.CSSProperties,
    page: {
      maxWidth: 980,
      margin: "0 auto",
      padding: "32px 16px",
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      display: "flex",
      flexDirection: "column",
      gap: 16,
    } as React.CSSProperties,
    header: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 } as React.CSSProperties,
    headerRight: { display: "flex", alignItems: "center", gap: 8 } as React.CSSProperties,
    h1: { fontSize: 26, margin: 0, lineHeight: 1.2 } as React.CSSProperties,
    h2: { fontSize: 16, margin: "0 0 8px" } as React.CSSProperties,
    h3: { fontSize: 13, margin: "0 0 6px", color: subtext } as React.CSSProperties,
    badge: { border: `1px solid ${border}`, borderRadius: 999, padding: "6px 10px", fontSize: 13 } as React.CSSProperties,
    iconBtn: {
      padding: "6px 10px", borderRadius: 999, border: `1px solid ${border}`,
      background: surface, cursor: "pointer", fontSize: 14, color: text,
    } as React.CSSProperties,
    controls: {
      border: `1px solid ${border}`, borderRadius: 14, padding: 12,
      display: "flex", flexDirection: "column", gap: 12,
    } as React.CSSProperties,
    row: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" } as React.CSSProperties,
    label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13 } as React.CSSProperties,
    input: {
      padding: "10px 12px", borderRadius: 10, border: `1px solid ${borderIn}`,
      background: surface, color: text, fontSize: 14, minWidth: 200,
    } as React.CSSProperties,
    select: {
      padding: "10px 12px", borderRadius: 10, border: `1px solid ${borderIn}`,
      minWidth: 160, background: surface, color: text,
    } as React.CSSProperties,
    talkButton: {
      padding: "14px 16px", borderRadius: 14, border: `1px solid ${borderIn}`,
      cursor: "pointer", fontWeight: 700, fontSize: 15, userSelect: "none",
      background: surface, color: text,
    } as React.CSSProperties,
    talkButtonActive: { border: "1px solid #999", transform: "scale(0.99)" } as React.CSSProperties,
    secondaryButton: {
      padding: "10px 12px", borderRadius: 12, border: `1px solid ${borderIn}`,
      background: surface, cursor: "pointer", color: text,
    } as React.CSSProperties,
    primaryButton: {
      padding: "10px 16px", borderRadius: 12, border: "none",
      background: dark ? "#3a5ccc" : "#2563eb", color: "#ffffff",
      cursor: "pointer", fontWeight: 600, fontSize: 14,
    } as React.CSSProperties,
    dangerButton: {
      padding: "10px 12px", borderRadius: 12, border: `1px solid ${dark ? "#5a2a2a" : "#fca5a5"}`,
      background: dark ? "#2a1a1a" : "#fff5f5", cursor: "pointer",
      color: dark ? "#f87171" : "#dc2626", fontSize: 13,
    } as React.CSSProperties,
    audioCard: { border: `1px solid ${border}`, borderRadius: 14, padding: 12 } as React.CSSProperties,
    helpText: { margin: "8px 0 0", fontSize: 13, color: subtext } as React.CSSProperties,
    grid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 } as React.CSSProperties,
    card: { border: `1px solid ${border}`, borderRadius: 14, padding: 12 } as React.CSSProperties,
    hr: { margin: "12px 0", border: 0, borderTop: `1px solid ${border}` } as React.CSSProperties,
    mono: { whiteSpace: "pre-wrap", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" } as React.CSSProperties,
    turn: { padding: 10, borderRadius: 12, border: `1px solid ${border}` } as React.CSSProperties,
    turnUser: { background: turnUser } as React.CSSProperties,
    turnAssistant: { background: turnAssist } as React.CSSProperties,
    // Dropdown
    dropdownWrapper: { position: "relative" } as React.CSSProperties,
    dropdownMenu: {
      position: "absolute", top: "calc(100% + 6px)", right: 0,
      background: surface, border: `1px solid ${border}`, borderRadius: 12,
      padding: "4px 0", minWidth: 200, zIndex: 100,
      boxShadow: dark ? "0 4px 16px rgba(0,0,0,0.5)" : "0 4px 16px rgba(0,0,0,0.12)",
    } as React.CSSProperties,
    dropdownItem: {
      padding: "10px 14px", cursor: "pointer", fontSize: 14,
      display: "flex", flexDirection: "column", gap: 2,
    } as React.CSSProperties,
    dropdownDivider: { borderTop: `1px solid ${border}`, margin: "4px 0" } as React.CSSProperties,
    dropdownAddNew: {
      padding: "10px 14px", cursor: "pointer", fontSize: 14,
      color: dark ? "#6b9eff" : "#2563eb", fontWeight: 500,
    } as React.CSSProperties,
    // Profile screen
    profileGrid: {
      display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12,
    } as React.CSSProperties,
    profileCard: {
      border: `1px solid ${border}`, borderRadius: 14, padding: 16,
      cursor: "pointer", background: surfaceAlt,
      transition: "border-color 0.15s",
    } as React.CSSProperties,
    profileName: { fontSize: 18, fontWeight: 600, margin: "0 0 6px" } as React.CSSProperties,
    langBadge: {
      display: "inline-block", fontSize: 12, padding: "2px 8px",
      borderRadius: 999, border: `1px solid ${border}`, color: subtext,
    } as React.CSSProperties,
    formCard: {
      border: `1px solid ${border}`, borderRadius: 14, padding: 16,
      display: "flex", flexDirection: "column", gap: 12,
    } as React.CSSProperties,
  };
}

// ── Profile Selection Screen ──────────────────────────────────────────────────

function ProfileScreen({
  styles,
  onSelect,
  onToggleDark,
  darkMode,
}: {
  styles: ReturnType<typeof buildStyles>;
  onSelect: (p: Profile) => void;
  onToggleDark: () => void;
  darkMode: boolean;
}) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [name, setName] = useState("");
  const [lang, setLang] = useState<TargetLanguage>("ko");
  const [level, setLevel] = useState("L1");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/users")
      .then((r) => r.json())
      .then(setProfiles)
      .catch(console.error);
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), targetLanguage: lang, level }),
      });
      const profile: Profile = await res.json();
      onSelect(profile);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.root}>
      <main style={styles.page}>
        <header style={styles.header}>
          <h1 style={styles.h1}>Converso</h1>
          <button style={styles.iconBtn} onClick={onToggleDark}>
            {darkMode ? "☀️" : "🌙"}
          </button>
        </header>

        {profiles.length > 0 && (
          <section style={styles.card}>
            <h2 style={styles.h2}>Select Profile</h2>
            <div style={styles.profileGrid}>
              {profiles.map((p) => (
                <div key={p.userId} style={styles.profileCard} onClick={() => onSelect(p)}>
                  <p style={styles.profileName}>{p.name}</p>
                  <span style={styles.langBadge}>{LANGUAGES[p.targetLanguage]?.name ?? p.targetLanguage}</span>
                  <span style={{ ...styles.langBadge, marginLeft: 4 }}>{p.level}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section style={styles.formCard}>
          <h2 style={styles.h2}>{profiles.length === 0 ? "Create your first profile" : "New Profile"}</h2>
          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={styles.label}>
              Name
              <input
                style={styles.input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                required
              />
            </label>
            <label style={styles.label}>
              Language to practice
              <select
                style={styles.select}
                value={lang}
                onChange={(e) => setLang(e.target.value as TargetLanguage)}
              >
                <option value="ko">Korean</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
              </select>
            </label>
            <label style={styles.label}>
              Starting level
              <select
                style={styles.select}
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              >
                <option value="L1">L1 — Absolute Beginner</option>
                <option value="L2">L2 — Elementary</option>
                <option value="L3">L3 — Intermediate</option>
                <option value="L4">L4 — Upper Intermediate</option>
                <option value="L5">L5 — Advanced</option>
              </select>
            </label>
            <div>
              <button type="submit" style={styles.primaryButton} disabled={loading}>
                {loading ? "Creating…" : "Create Profile"}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────

export default function ClientApp() {
  const [darkMode, setDarkMode] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);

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
    level: "L1",
    corrections: true,
    topic: "casual conversation",
    errorProfile: {},
  });

  const [talkHover, setTalkHover] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const styles = useMemo(() => buildStyles(darkMode), [darkMode]);

  const canRecord = useMemo(
    () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
    []
  );

  useEffect(() => {
    fetch("/api/users").then((r) => r.json()).then(setProfiles).catch(console.error);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [dropdownOpen]);

  // When a profile is selected, seed agentState from the profile and load history
  async function handleSelectProfile(p: Profile) {
    setSelectedProfile(p);
    setDropdownOpen(false);
    fetch("/api/users").then((r) => r.json()).then(setProfiles).catch(console.error);
    setAgentState({
      targetLanguage: p.targetLanguage as TargetLanguage,
      level: (p.level as AgentState["level"]) ?? "L1",
      corrections: true,
      topic: "casual conversation",
      errorProfile: {},
    });
    clearChat();
    try {
      const res = await fetch(`/api/users/${p.userId}/turns`);
      const savedTurns: Turn[] = await res.json();
      if (savedTurns.length > 0) setTurns(savedTurns);
    } catch (err) {
      console.error("Failed to load conversation history:", err);
    }
  }

  function clearChat() {
    setTurns([]);
    setTranscript("");
    setAssistantText("");
    setFeedback("");
  }

  async function handleUndo() {
    if (!selectedProfile || turns.length < 2) return;
    const remaining = turns.slice(0, -2);
    setTurns(remaining);
    setTranscript("");
    setAssistantText("");
    setFeedback("");
    // Wipe turns in DB and re-save remaining
    await fetch(`/api/users/${selectedProfile.userId}/turns`, { method: "DELETE" });
    if (remaining.length > 0) {
      await fetch(`/api/users/${selectedProfile.userId}/turns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turns: remaining }),
      });
    }
  }

  async function handleDeleteProfile() {
    if (!selectedProfile) return;
    if (!confirm(`Delete all data for "${selectedProfile.name}"? This cannot be undone.`)) return;
    await fetch(`/api/users/${selectedProfile.userId}`, { method: "DELETE" });
    setSelectedProfile(null);
    setProfiles([]);
  }

  function uiStatusLabel(s: typeof status) {
    switch (s) {
      case "idle":      return "Ready";
      case "recording": return "Recording…";
      case "stt":       return "Transcribing…";
      case "thinking":  return "Thinking…";
      case "tts":       return "Generating speech…";
      case "playing":   return "Playing…";
      case "error":     return "Error";
    }
  }

  async function startRecording() {
    if (!canRecord) return;
    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();

    setTranscript("");
    setAssistantText("");
    setFeedback("");

    try {
      setStatus("recording");
      setIsRecording(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        try {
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
    try {
      recorder.stop();
    } catch (err) {
      console.error(err);
      setStatus("error");
      setFeedback("Failed to stop recording.");
    }
  }

  async function runPipeline(audioBlob: Blob) {
    if (!selectedProfile) return;

    // 1) STT
    setStatus("stt");
    const sttForm = new FormData();
    sttForm.append("audio", audioBlob, "speech.webm");
    sttForm.append("language", agentState.targetLanguage);

    const sttRes = await fetch("/api/stt", { method: "POST", body: sttForm });
    if (!sttRes.ok) { setStatus("error"); setFeedback("STT failed."); return; }

    const { transcript: userText = "" } = (await sttRes.json()) as { transcript?: string };
    const trimmed = userText.trim();
    setTranscript(trimmed);

    if (!trimmed) {
      setStatus("idle");
      setFeedback("I didn't catch that. Try speaking a bit louder/closer to the mic.");
      return;
    }

    const nextTurns: Turn[] = [...turns, { role: "user", text: trimmed }];
    setTurns(nextTurns);

    // 2) Agent
    setStatus("thinking");
    const agentRes = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turns: nextTurns, state: agentState, userId: selectedProfile.userId }),
    });

    if (!agentRes.ok) { setStatus("error"); setFeedback("Agent failed."); return; }

    const agentJson = (await agentRes.json()) as {
      assistant_reply?: string;
      feedback_en?: string;
      new_state?: AgentState;
    };

    const reply = (agentJson.assistant_reply ?? "").trim();
    const fb    = (agentJson.feedback_en ?? "").trim();

    setAssistantText(reply);
    setFeedback(fb);
    if (agentJson.new_state) setAgentState(agentJson.new_state);

    const withAssistant: Turn[] = [...nextTurns, { role: "assistant", text: reply }];
    setTurns(withAssistant);

    // Save new turns to DB (fire and forget)
    fetch(`/api/users/${selectedProfile.userId}/turns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turns: [
        { role: "user", text: trimmed },
        { role: "assistant", text: reply },
      ]}),
    }).catch(console.error);

    // 3) TTS
    setStatus("tts");
    const ttsRes = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: reply, voice: "nova", speed: 1.0 }),
    });

    if (!ttsRes.ok) {
      setStatus("error");
      setFeedback((prev) => (prev ? prev + "\n\n" : "") + "TTS failed.");
      return;
    }

    if (!ttsRes.headers.get("content-type")?.includes("audio")) { setStatus("idle"); return; }

    const buf = await ttsRes.arrayBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));

    if (audioRef.current) {
      const prevSrc = audioRef.current.src;
      audioRef.current.src = url;
      audioRef.current.playbackRate = 1.0;
      if (prevSrc.startsWith("blob:")) URL.revokeObjectURL(prevSrc);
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
      URL.revokeObjectURL(url);
      setStatus("idle");
    }
  }

  if (!selectedProfile) {
    return (
      <ProfileScreen
        styles={styles}
        onSelect={handleSelectProfile}
        onToggleDark={() => setDarkMode((d) => !d)}
        darkMode={darkMode}
      />
    );
  }

  const langName = LANGUAGES[agentState.targetLanguage]?.name ?? agentState.targetLanguage;

  return (
    <div style={styles.root}>
      <main style={styles.page}>
        <header style={styles.header}>
          <h1 style={styles.h1}>Converso</h1>
          <div style={styles.headerRight}>
            <span style={{ fontSize: 13, color: "#888" }}>{selectedProfile.name}</span>
            <div style={styles.badge}>{uiStatusLabel(status)}</div>
            <div style={styles.dropdownWrapper} ref={dropdownRef}>
              <button style={styles.iconBtn} onClick={() => setDropdownOpen((o) => !o)}>
                Switch Profile ▾
              </button>
              {dropdownOpen && (
                <div style={styles.dropdownMenu}>
                  {profiles
                    .filter((p) => p.userId !== selectedProfile.userId)
                    .map((p) => (
                      <div
                        key={p.userId}
                        style={styles.dropdownItem}
                        onClick={() => handleSelectProfile(p)}
                      >
                        <span style={{ fontWeight: 500 }}>{p.name}</span>
                        <span style={{ fontSize: 12, opacity: 0.6 }}>
                          {LANGUAGES[p.targetLanguage]?.name ?? p.targetLanguage} · {p.level}
                        </span>
                      </div>
                    ))}
                  {profiles.filter((p) => p.userId !== selectedProfile.userId).length > 0 && (
                    <div style={styles.dropdownDivider} />
                  )}
                  <div
                    style={styles.dropdownAddNew}
                    onClick={() => { setDropdownOpen(false); setSelectedProfile(null); }}
                  >
                    + Add New Profile
                  </div>
                </div>
              )}
            </div>
            <button style={styles.iconBtn} onClick={() => setDarkMode((d) => !d)}>
              {darkMode ? "☀️" : "🌙"}
            </button>
            <button style={styles.dangerButton} onClick={handleDeleteProfile} title="Delete my data">
              ⚠
            </button>
          </div>
        </header>

        <section style={styles.controls}>
          <button
            style={{
              ...styles.talkButton,
              background: isRecording
                ? (talkHover ? "#dc2626" : "#16a34a")
                : styles.talkButton.background,
              color: isRecording ? "#ffffff" : styles.talkButton.color,
              border: isRecording ? "none" : styles.talkButton.border,
            }}
            onClick={isRecording ? stopRecording : startRecording}
            onMouseEnter={() => setTalkHover(true)}
            onMouseLeave={() => setTalkHover(false)}
            disabled={!canRecord}
          >
            {isRecording ? "Recording…" : "Start"}
          </button>

          <div style={styles.row}>
            <button
              style={{ ...styles.secondaryButton, opacity: turns.length < 2 ? 0.4 : 1 }}
              onClick={handleUndo}
              disabled={turns.length < 2}
              title="Remove last exchange and re-record"
            >
              ↩ Undo
            </button>
          </div>

          <div style={styles.row}>
            <span style={{ fontSize: 13, color: "#888" }}>Level: {agentState.level}</span>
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
            Tip: If you don&apos;t hear audio, click play manually (some browsers block autoplay).
          </p>
        </section>

        <section style={styles.grid}>
          <div style={styles.card}>
            <h2 style={styles.h2}>Transcript</h2>
            <div style={styles.mono}>{transcript || "—"}</div>
          </div>

          <div style={styles.card}>
            <h2 style={styles.h2}>Assistant ({langName})</h2>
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
            <div style={{ opacity: 0.6 }}>—</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[...turns].reverse().map((t, idx) => (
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
    </div>
  );
}
