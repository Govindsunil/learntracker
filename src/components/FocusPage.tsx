import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useFocusTimer, useTimer } from "../hooks/useFocusTimer";
import { useEntries } from "../hooks/useData";
import { useToast } from "../hooks/useToast";
import { localDateStr, offsetDateStr } from "../lib/date";
import {
  Play,
  Pause,
  RotateCcw,
  Check,
  Zap,
  Clock,
  Trophy,
  Brain,
  Coffee,
  Target,
  BookOpen,
  Tag,
  Flame,
  StickyNote,
  ChevronDown,
  ChevronUp,
  Trash2,
  TrendingUp,
  Star,
} from "lucide-react";

const PRESETS = [
  {
    label: "Pomodoro",
    minutes: 25,
    icon: Brain,
    accent: "#10b981",
    accentLight: "rgba(16,185,129,0.12)",
    description: "25 min",
  },
  {
    label: "Short Break",
    minutes: 5,
    icon: Coffee,
    accent: "#0ea5e9",
    accentLight: "rgba(14,165,233,0.12)",
    description: "5 min",
  },
  {
    label: "Long Break",
    minutes: 15,
    icon: Coffee,
    accent: "#06b6d4",
    accentLight: "rgba(6,182,212,0.12)",
    description: "15 min",
  },
  {
    label: "Deep Focus",
    minutes: 45,
    icon: Zap,
    accent: "#f59e0b",
    accentLight: "rgba(245,158,11,0.12)",
    description: "45 min",
  },
];

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function SessionRow({
  session: s,
  onDelete,
}: {
  session: any;
  onDelete: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [confirming, setConfirming] = useState(false);

  function handleDelete(e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirming) {
      setConfirming(true);
      return;
    }
    onDelete();
  }

  return (
    <div
      style={{
        padding: "12px 18px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "1px solid var(--border-primary)",
        background: hovered ? "var(--bg-secondary)" : "transparent",
        transition: "background 0.15s",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setConfirming(false);
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <div
          style={{
            width: "34px",
            height: "34px",
            borderRadius: "10px",
            background: "rgba(16,185,129,0.1)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Zap size={14} style={{ color: "#10b981" }} />
        </div>
        <div>
          <div
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: "var(--text-primary)",
            }}
          >
            {s.subject}
          </div>
          {s.topic && (
            <div style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>
              {s.topic}
            </div>
          )}
          {s.notes && (
            <div
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                marginTop: "2px",
                display: "flex",
                alignItems: "center",
                gap: "3px",
              }}
            >
              <StickyNote size={10} />
              {s.notes}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        {hovered && (
          <button
            onClick={handleDelete}
            title={confirming ? "Click again to confirm" : "Delete session"}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: confirming ? "4px 10px" : "5px",
              background: confirming
                ? "rgba(239,68,68,0.12)"
                : "var(--bg-tertiary)",
              border: `1px solid ${confirming ? "rgba(239,68,68,0.4)" : "transparent"}`,
              borderRadius: "8px",
              cursor: "pointer",
              color: confirming ? "#ef4444" : "var(--text-tertiary)",
              fontSize: "11px",
              fontWeight: 600,
              transition: "all 0.15s",
            }}
          >
            <Trash2 size={13} />
            {confirming && "Confirm?"}
          </button>
        )}
        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {s.duration_minutes}m
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>
            {new Date(s.started_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FocusPage({ savedSubjects }: { savedSubjects: string[] }) {
  const { sessions, addSession, deleteSession } = useFocusTimer();
  const { entries } = useEntries();
  const { show } = useToast();

  const { timeLeft, isRunning, isBreak: isBreakMode, start, pause, reset, finish } = useTimer();

  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [showComplete, setShowComplete] = useState(false);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [sessionNote, setSessionNote] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [dailyGoalHours, setDailyGoalHours] = useState(() => {
    const stored = localStorage.getItem("focusDailyGoal");
    return stored ? parseFloat(stored) : 4;
  });
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [customMinutes, setCustomMinutes] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [activeMinutes, setActiveMinutes] = useState(PRESETS[0].minutes);
  const completionLoggedRef = useRef(false);

  const subjects = useMemo(() => {
    const s = new Set(savedSubjects);
    entries.forEach((e: any) => {
      if (e.subject) s.add(e.subject);
    });
    return Array.from(s).sort();
  }, [entries, savedSubjects]);

  const todayStr = localDateStr();
  const todaySessions = sessions.filter((s) =>
    s.started_at.startsWith(todayStr),
  );
  const todayMinutes = todaySessions.reduce(
    (sum, s) => sum + s.duration_minutes,
    0,
  );
  const todayHours = Math.round((todayMinutes / 60) * 10) / 10;
  const todayCount = todaySessions.length;

  const totalMinutes = sessions.reduce((sum, s) => sum + s.duration_minutes, 0);
  const longestSession =
    sessions.length > 0
      ? Math.max(...sessions.map((s) => s.duration_minutes))
      : 0;

  // Weekly chart data (past 7 days)
  const weekData = useMemo(() => {
    const days: { label: string; date: string; minutes: number }[] = [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 6; i >= 0; i--) {
      const dateStr = offsetDateStr(-i);
      const d = new Date();
      d.setDate(d.getDate() - i);
      const minutes = sessions
        .filter((s) => s.started_at.startsWith(dateStr))
        .reduce((sum, s) => sum + s.duration_minutes, 0);
      days.push({
        label: i === 0 ? "Today" : dayNames[d.getDay()],
        date: dateStr,
        minutes,
      });
    }
    return days;
  }, [sessions]);

  const weekMaxMinutes = Math.max(...weekData.map((d) => d.minutes), 1);

  // Peak study time (hour of day)
  const peakHour = useMemo(() => {
    if (sessions.length === 0) return null;
    const hourCounts: Record<number, number> = {};
    sessions.forEach((s) => {
      const h = new Date(s.started_at).getHours();
      hourCounts[h] = (hourCounts[h] || 0) + s.duration_minutes;
    });
    const peak = Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0];
    if (!peak) return null;
    const h = parseInt(peak[0], 10);
    const suffix = h >= 12 ? "pm" : "am";
    const display = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${display}${suffix}`;
  }, [sessions]);

  // Subject focus breakdown this week
  const subjectWeekData = useMemo(() => {
    const weekStr = offsetDateStr(-6);
    const map: Record<string, number> = {};
    sessions
      .filter((s) => s.started_at >= weekStr)
      .forEach((s) => {
        map[s.subject] = (map[s.subject] || 0) + s.duration_minutes;
      });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [sessions]);

  const preset = PRESETS[selectedPreset];

  const activeDurationSeconds = Math.max(60, activeMinutes * 60);
  const totalDuration = activeDurationSeconds;
  const goalProgress = Math.min((todayHours / dailyGoalHours) * 100, 100);

  const handleCompleteSession = useCallback(
    async (minutes: number, note = sessionNote) => {
      if (minutes <= 0 || isBreakMode || completionLoggedRef.current) return;
      completionLoggedRef.current = true;
      await addSession({
        subject: subject || "General",
        topic,
        duration_minutes: minutes,
        completed: true,
        notes: note,
      });
      show(`Great focus! ${minutes} minutes logged`, "success");
    },
    [addSession, isBreakMode, sessionNote, show, subject, topic],
  );

  useEffect(() => {
    if (
      !isRunning &&
      timeLeft === 0 &&
      !showComplete &&
      !isBreakMode &&
      !completionLoggedRef.current
    ) {
      const completedMinutes = Math.max(
        1,
        Math.round(activeDurationSeconds / 60),
      );
      void handleCompleteSession(completedMinutes);
      setShowComplete(true);
      setSessionDuration(completedMinutes);
      setShowNoteInput(false);
      setSessionNote("");
    }
  }, [
    handleCompleteSession,
    isRunning,
    timeLeft,
    showComplete,
    isBreakMode,
    activeDurationSeconds,
  ]);

  function handleStart() {
    if (!subject && !isBreakMode) {
      show("Please enter a subject to start focusing", "error");
      return;
    }
    completionLoggedRef.current = false;
    setSessionDuration(0);
    start();
  }

  function handleReset() {
    completionLoggedRef.current = false;
    const nextMinutes = Math.max(
      1,
      showCustom ? parseInt(customMinutes || "0", 10) : activeMinutes,
    );
    reset(nextMinutes, isBreakMode);
    setShowComplete(false);
    setSessionDuration(0);
    setShowNoteInput(false);
    setSessionNote("");
  }

  async function handleFinish() {
    const elapsed = finish();
    const minutes = Math.round(elapsed / 60);
    if (minutes > 0 && !isBreakMode) {
      await handleCompleteSession(minutes);
    }
    setShowComplete(true);
    setSessionDuration(minutes);
    setShowNoteInput(false);
    setSessionNote("");
  }

  function selectPreset(index: number) {
    completionLoggedRef.current = false;
    setSelectedPreset(index);
    const p = PRESETS[index];
    setActiveMinutes(p.minutes);
    reset(p.minutes, index === 1 || index === 2);
    setShowComplete(false);
    setSessionDuration(0);
    setShowCustom(false);
    setShowNoteInput(false);
    setSessionNote("");
  }

  function applyCustomMinutes() {
    const mins = parseInt(customMinutes, 10);
    if (!mins || mins < 1 || mins > 240) {
      show("Enter a duration between 1 and 240 minutes", "error");
      return;
    }
    completionLoggedRef.current = false;
    setActiveMinutes(mins);
    reset(mins, false);
    setShowCustom(false);
    setShowComplete(false);
    setSessionDuration(0);
  }

  function saveGoal() {
    const val = parseFloat(goalInput);
    if (!val || val <= 0 || val > 24) return;
    setDailyGoalHours(val);
    localStorage.setItem("focusDailyGoal", String(val));
    setEditingGoal(false);
  }

  const progress =
    totalDuration > 0 ? ((totalDuration - timeLeft) / totalDuration) * 100 : 0;

  const ringColor = isBreakMode ? "#10b981" : preset.accent;

  const card: React.CSSProperties = {
    background: "var(--bg-card)",
    border: "1px solid var(--border-primary)",
    borderRadius: "16px",
  };

  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "20px" }}
    >
      {/* Header */}
      <div
        style={{
          background: `linear-gradient(135deg, rgba(16,185,129,0.15) 0%, rgba(14,165,233,0.1) 100%)`,
          border: "1px solid var(--border-primary)",
          borderRadius: "20px",
          padding: "24px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <h2
              style={{
                fontSize: "22px",
                fontWeight: 700,
                color: "var(--text-primary)",
                margin: 0,
              }}
            >
              Focus Timer
            </h2>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-secondary)",
                margin: "4px 0 0",
              }}
            >
              Deep work sessions to accelerate your learning
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Flame size={16} style={{ color: "#f59e0b" }} />
            <span
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              {todayCount} session{todayCount !== 1 ? "s" : ""} today
            </span>
          </div>
        </div>

        {/* Daily goal progress */}
        <div style={{ marginTop: "16px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "6px",
            }}
          >
            <span
              style={{
                fontSize: "12px",
                color: "var(--text-tertiary)",
                display: "flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Target size={12} /> Daily Goal
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {todayHours}h / {dailyGoalHours}h
              </span>
              {editingGoal ? (
                <div style={{ display: "flex", gap: "4px" }}>
                  <input
                    type="number"
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && saveGoal()}
                    placeholder="hrs"
                    style={{
                      width: "52px",
                      padding: "2px 6px",
                      borderRadius: "6px",
                      border: "1px solid var(--border-primary)",
                      background: "var(--bg-secondary)",
                      color: "var(--text-primary)",
                      fontSize: "12px",
                    }}
                    autoFocus
                  />
                  <button
                    onClick={saveGoal}
                    style={{
                      padding: "2px 8px",
                      background: "#10b981",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "11px",
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditingGoal(false)}
                    style={{
                      padding: "2px 6px",
                      background: "var(--bg-tertiary)",
                      color: "var(--text-secondary)",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "11px",
                      cursor: "pointer",
                    }}
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setGoalInput(String(dailyGoalHours));
                    setEditingGoal(true);
                  }}
                  style={{
                    fontSize: "11px",
                    color: "var(--accent)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    textDecoration: "underline",
                    padding: 0,
                  }}
                >
                  Edit
                </button>
              )}
            </div>
          </div>
          <div
            style={{
              height: "6px",
              background: "var(--bg-tertiary)",
              borderRadius: "99px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${goalProgress}%`,
                background:
                  goalProgress >= 100
                    ? "#10b981"
                    : "linear-gradient(90deg, #10b981, #0ea5e9)",
                borderRadius: "99px",
                transition: "width 0.6s ease",
              }}
            />
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "12px",
        }}
      >
        {[
          { label: "Today", value: `${todayHours}h`, color: "#10b981" },
          {
            label: "Sessions",
            value: String(todayCount),
            color: "var(--text-primary)",
          },
          {
            label: "Total",
            value: `${Math.round((totalMinutes / 60) * 10) / 10}h`,
            color: "#0ea5e9",
          },
          { label: "Best", value: `${longestSession}m`, color: "#f59e0b" },
        ].map((stat) => (
          <div
            key={stat.label}
            style={{ ...card, padding: "14px 12px", textAlign: "center" }}
          >
            <div
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                marginBottom: "4px",
                fontWeight: 500,
              }}
            >
              {stat.label}
            </div>
            <div
              style={{ fontSize: "20px", fontWeight: 700, color: stat.color }}
            >
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Weekly Activity + Insights */}
      {sessions.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "16px",
          }}
        >
          {/* Weekly bar chart */}
          <div style={{ ...card, padding: "18px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "14px",
              }}
            >
              <TrendingUp size={15} style={{ color: "#10b981" }} />
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                This Week
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  fontSize: "11px",
                  color: "var(--text-tertiary)",
                }}
              >
                {weekData.reduce((s, d) => s + d.minutes, 0)}m total
              </span>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: "6px",
                height: "64px",
              }}
            >
              {weekData.map((day) => {
                const pct =
                  weekMaxMinutes > 0 ? (day.minutes / weekMaxMinutes) * 100 : 0;
                const isToday = day.label === "Today";
                return (
                  <div
                    key={day.date}
                    style={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "4px",
                      height: "100%",
                      justifyContent: "flex-end",
                    }}
                  >
                    <div
                      title={`${day.label}: ${day.minutes}m`}
                      style={{
                        width: "100%",
                        height: `${Math.max(pct, 4)}%`,
                        minHeight: day.minutes > 0 ? "4px" : "2px",
                        background: isToday
                          ? "#10b981"
                          : day.minutes > 0
                            ? "var(--accent)"
                            : "var(--bg-tertiary)",
                        borderRadius: "4px 4px 0 0",
                        transition: "height 0.3s",
                        opacity: day.minutes === 0 ? 0.35 : 1,
                      }}
                    />
                    <span
                      style={{
                        fontSize: "9px",
                        color: isToday ? "#10b981" : "var(--text-tertiary)",
                        fontWeight: isToday ? 700 : 400,
                      }}
                    >
                      {day.label === "Today" ? "Now" : day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Insights panel */}
          <div
            style={{
              ...card,
              padding: "18px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "2px",
              }}
            >
              <Star size={15} style={{ color: "#f59e0b" }} />
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                Insights
              </span>
            </div>

            {peakHour && (
              <div
                style={{
                  padding: "10px 12px",
                  background: "var(--bg-secondary)",
                  borderRadius: "10px",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <div
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "8px",
                    background: "rgba(245,158,11,0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Clock size={15} style={{ color: "#f59e0b" }} />
                </div>
                <div>
                  <div
                    style={{ fontSize: "11px", color: "var(--text-tertiary)" }}
                  >
                    Peak Study Time
                  </div>
                  <div
                    style={{
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "var(--text-primary)",
                    }}
                  >
                    {peakHour}
                  </div>
                </div>
              </div>
            )}

            {subjectWeekData.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "var(--text-tertiary)",
                    marginBottom: "8px",
                    fontWeight: 500,
                  }}
                >
                  Top subjects this week
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  {subjectWeekData.map(([subject, mins]) => {
                    const pct = (mins / (subjectWeekData[0]?.[1] || 1)) * 100;
                    return (
                      <div key={subject}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: "3px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "11px",
                              color: "var(--text-primary)",
                              fontWeight: 500,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              maxWidth: "65%",
                            }}
                          >
                            {subject}
                          </span>
                          <span
                            style={{
                              fontSize: "11px",
                              color: "var(--text-tertiary)",
                            }}
                          >
                            {mins}m
                          </span>
                        </div>
                        <div
                          style={{
                            height: "4px",
                            background: "var(--bg-tertiary)",
                            borderRadius: "99px",
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              height: "100%",
                              width: `${pct}%`,
                              background: "#10b981",
                              borderRadius: "99px",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Timer Card */}
      <div style={{ ...card, padding: "28px 20px" }}>
        {/* Preset selector */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: "8px",
            marginBottom: "24px",
          }}
        >
          {PRESETS.map((p, i) => {
            const Icon = p.icon;
            const active = selectedPreset === i;
            return (
              <button
                key={p.label}
                onClick={() => selectPreset(i)}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "6px",
                  padding: "12px 8px",
                  borderRadius: "14px",
                  border: `2px solid ${active ? p.accent : "var(--border-primary)"}`,
                  background: active ? p.accentLight : "var(--bg-secondary)",
                  cursor: "pointer",
                  transition: "all 0.18s",
                  outline: "none",
                }}
              >
                <div
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "10px",
                    background: active ? p.accent : "var(--bg-tertiary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: "all 0.18s",
                  }}
                >
                  <Icon
                    size={15}
                    style={{ color: active ? "white" : "var(--text-tertiary)" }}
                  />
                </div>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    color: active ? p.accent : "var(--text-secondary)",
                    textAlign: "center",
                    lineHeight: 1.2,
                  }}
                >
                  {p.label}
                </span>
                <span
                  style={{
                    fontSize: "10px",
                    color: active ? p.accent : "var(--text-tertiary)",
                    opacity: 0.85,
                  }}
                >
                  {p.description}
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom duration */}
        <div style={{ textAlign: "center", marginBottom: "20px" }}>
          <button
            onClick={() => setShowCustom((v) => !v)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              fontSize: "12px",
              color: "var(--text-tertiary)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "2px 8px",
            }}
          >
            {showCustom ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            Custom duration
          </button>
          {showCustom && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                marginTop: "8px",
              }}
            >
              <input
                type="number"
                min={1}
                max={240}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                placeholder="Minutes"
                onKeyDown={(e) => e.key === "Enter" && applyCustomMinutes()}
                style={{
                  width: "90px",
                  padding: "6px 10px",
                  borderRadius: "10px",
                  border: "1px solid var(--border-primary)",
                  background: "var(--bg-secondary)",
                  color: "var(--text-primary)",
                  fontSize: "14px",
                  textAlign: "center",
                  outline: "none",
                }}
              />
              <button
                onClick={applyCustomMinutes}
                style={{
                  padding: "6px 14px",
                  background: "var(--accent)",
                  color: "white",
                  border: "none",
                  borderRadius: "10px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Set
              </button>
            </div>
          )}
        </div>

        {/* Subject / Topic inputs */}
        {!isBreakMode && (
          <div
            style={{
              maxWidth: "400px",
              margin: "0 auto 24px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div style={{ position: "relative" }}>
              <BookOpen
                size={15}
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-tertiary)",
                  pointerEvents: "none",
                }}
              />
              <input
                list="focus-subjects"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="What are you studying?"
                maxLength={100}
                style={{
                  width: "100%",
                  padding: "11px 14px 11px 38px",
                  borderRadius: "12px",
                  border: `1.5px solid ${subject ? "var(--accent)" : "var(--border-primary)"}`,
                  background: "var(--bg-secondary)",
                  color: "var(--text-primary)",
                  fontSize: "14px",
                  fontWeight: 500,
                  outline: "none",
                  boxSizing: "border-box",
                  transition: "border-color 0.2s",
                }}
              />
              <datalist id="focus-subjects">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div style={{ position: "relative" }}>
              <Tag
                size={14}
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-tertiary)",
                  pointerEvents: "none",
                }}
              />
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic (optional)"
                maxLength={200}
                style={{
                  width: "100%",
                  padding: "9px 14px 9px 36px",
                  borderRadius: "12px",
                  border: "1.5px solid var(--border-primary)",
                  background: "var(--bg-secondary)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  outline: "none",
                  boxSizing: "border-box",
                  transition: "border-color 0.2s",
                }}
                onFocus={(e) => (e.target.style.borderColor = "var(--accent)")}
                onBlur={(e) =>
                  (e.target.style.borderColor = "var(--border-primary)")
                }
              />
            </div>
          </div>
        )}

        {/* Timer Display */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div
            style={{ position: "relative", width: "240px", height: "240px" }}
          >
            <svg
              style={{
                width: "100%",
                height: "100%",
                transform: "rotate(-90deg)",
              }}
              viewBox="0 0 100 100"
            >
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="var(--bg-tertiary)"
                strokeWidth="5"
              />
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke={ringColor}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 45}`}
                strokeDashoffset={`${2 * Math.PI * 45 * (1 - progress / 100)}`}
                style={{
                  transition: "stroke-dashoffset 1s linear, stroke 0.3s",
                }}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px",
              }}
            >
              <div
                style={{
                  fontSize: "48px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  letterSpacing: "-1px",
                  lineHeight: 1,
                }}
              >
                {formatTime(timeLeft)}
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: "var(--text-tertiary)",
                  fontWeight: 500,
                }}
              >
                {isRunning
                  ? isBreakMode
                    ? "Relaxing..."
                    : "Focusing..."
                  : isBreakMode
                    ? "Break time"
                    : "Ready to focus"}
              </div>
              {subject && !isBreakMode && (
                <div
                  style={{
                    marginTop: "4px",
                    fontSize: "11px",
                    color: preset.accent,
                    fontWeight: 600,
                    maxWidth: "140px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {subject}
                </div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginTop: "24px",
            }}
          >
            {!isRunning ? (
              <button
                onClick={handleStart}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "12px 32px",
                  background: preset.accent,
                  color: "white",
                  border: "none",
                  borderRadius: "14px",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: "pointer",
                  boxShadow: `0 4px 20px ${preset.accent}40`,
                  transition: "all 0.18s",
                }}
              >
                <Play size={20} fill="currentColor" /> Start
              </button>
            ) : (
              <button
                onClick={pause}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "12px 32px",
                  background: "#f59e0b",
                  color: "white",
                  border: "none",
                  borderRadius: "14px",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: "pointer",
                  boxShadow: "0 4px 20px rgba(245,158,11,0.3)",
                  transition: "all 0.18s",
                }}
              >
                <Pause size={20} /> Pause
              </button>
            )}
            <button
              onClick={handleReset}
              title="Reset"
              style={{
                padding: "12px",
                background: "var(--bg-tertiary)",
                color: "var(--text-secondary)",
                border: "none",
                borderRadius: "14px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.18s",
              }}
            >
              <RotateCcw size={18} />
            </button>
            {isRunning && !isBreakMode && (
              <button
                onClick={() => {
                  pause();
                  setShowNoteInput(true);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "12px 24px",
                  background: "#0ea5e9",
                  color: "white",
                  border: "none",
                  borderRadius: "14px",
                  fontSize: "14px",
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "0 4px 16px rgba(14,165,233,0.3)",
                  transition: "all 0.18s",
                }}
              >
                <Check size={18} /> Done
              </button>
            )}
          </div>

          {/* Session note before finishing */}
          {showNoteInput && (
            <div
              style={{
                marginTop: "20px",
                width: "100%",
                maxWidth: "400px",
                background: "var(--bg-secondary)",
                borderRadius: "14px",
                border: "1px solid var(--border-primary)",
                padding: "16px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  marginBottom: "10px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                <StickyNote size={14} style={{ color: "#10b981" }} />
                Quick reflection (optional)
              </div>
              <textarea
                value={sessionNote}
                onChange={(e) => setSessionNote(e.target.value)}
                placeholder="What did you learn? Any blockers?"
                rows={2}
                maxLength={2000}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-primary)",
                  background: "var(--bg-card)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  resize: "none",
                  outline: "none",
                  boxSizing: "border-box",
                  marginBottom: "10px",
                }}
                autoFocus
              />
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  onClick={handleFinish}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#10b981",
                    color: "white",
                    border: "none",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Log Session
                </button>
                <button
                  onClick={() => {
                    setShowNoteInput(false);
                    start();
                  }}
                  style={{
                    padding: "8px 12px",
                    background: "var(--bg-tertiary)",
                    color: "var(--text-secondary)",
                    border: "none",
                    borderRadius: "8px",
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  Resume
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Completion */}
        {showComplete && (
          <div
            style={{
              marginTop: "20px",
              textAlign: "center",
              padding: "16px",
              background: "rgba(16,185,129,0.08)",
              border: "1px solid rgba(16,185,129,0.25)",
              borderRadius: "14px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                color: "#10b981",
                fontWeight: 600,
              }}
            >
              <Trophy size={18} />
              Session complete!
              {sessionDuration > 0 ? ` ${sessionDuration} min logged.` : ""}
            </div>
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-tertiary)",
                marginTop: "4px",
              }}
            >
              Take a break or start another session.
            </p>
          </div>
        )}
      </div>

      {/* Recent Sessions */}
      <div style={{ ...card, overflow: "hidden" }}>
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid var(--border-primary)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Clock size={16} style={{ color: "#10b981" }} />
          <span
            style={{
              fontWeight: 600,
              fontSize: "14px",
              color: "var(--text-primary)",
            }}
          >
            Recent Sessions
          </span>
          {sessions.length > 0 && (
            <span
              style={{
                marginLeft: "auto",
                fontSize: "11px",
                color: "var(--text-tertiary)",
              }}
            >
              {sessions.length} total
            </span>
          )}
        </div>
        <div>
          {sessions.slice(0, 8).map((s) => (
            <SessionRow
              key={s.id}
              session={s}
              onDelete={async () => {
                await deleteSession(s.id);
              }}
            />
          ))}
          {sessions.length === 0 && (
            <div
              style={{
                padding: "32px",
                textAlign: "center",
                color: "var(--text-tertiary)",
                fontSize: "13px",
              }}
            >
              No focus sessions yet. Start your first timer above!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
