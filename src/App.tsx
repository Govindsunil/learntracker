import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { useEntries, useGoals, useStats } from "./hooks/useData";
import type { SubjectInfo } from "./hooks/useData";
import type { LearningEntry, LearningGoal, TabId } from "./types";
import {
  LayoutDashboard,
  BookOpen,
  Target,
  Download,
  Keyboard,
  Plus,
  Search,
  Sun,
  Moon,
  ChevronRight,
  Clock,
  Flame,
  AlertCircle,
  Trash2,
  X,
  ArrowLeft,
  Calendar,
  BarChart3,
  Brain,
  Zap,
  FileText,
  FileJson,
  FileSpreadsheet,
  Lightbulb,
  Award,
  Upload,
  TrendingUp,
  Activity,
  PieChart,
  CheckCircle2,
  CalendarDays,
  ListChecks,
  Tag,
  GraduationCap,
  BookMarked,
  Globe as Globe2,
  Pencil,
  Save,
  Play,
  Pause,
  Square,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  Minus,
  Timer,
  Eye,
  ChevronLeft,
  Trophy,
  Menu,
  Layers,
  RefreshCw,
  LogOut,
} from "lucide-react";
import SchedulePage from "./components/SchedulePage";
import MasteryPage from "./components/MasteryPage";
import FocusPage from "./components/FocusPage";
import AchievementsPage from "./components/AchievementsPage";
import InsightsPage from "./components/InsightsPage";
import ChatAssistant from "./components/ChatAssistant";
import AuthPage from "./components/AuthPage";
import { getSubjectColor } from "./lib/utils";
import { localDateStr, offsetDateStr } from "./lib/date";
import {
  create,
  createMany,
  getCurrentUser,
  list,
  logout,
  remove as removeDocument,
  type AuthUser,
} from "./lib/api";

const NAV_ITEMS: { id: TabId; label: string; icon: any }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "daily-log", label: "Daily Log", icon: BookOpen },
  { id: "subjects", label: "Subjects", icon: Layers },
  { id: "goals", label: "Goals", icon: Target },
  { id: "review", label: "Review", icon: RefreshCw },
  { id: "schedule", label: "Schedule", icon: Clock },
  { id: "mastery", label: "Mastery", icon: Trophy },
  { id: "focus", label: "Focus", icon: Zap },
  { id: "achievements", label: "Achievements", icon: Award },
  { id: "insights", label: "Insights", icon: TrendingUp },
  { id: "export", label: "Export", icon: Download },
  { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
];

const MOBILE_NAV: { id: TabId; label: string; icon: any }[] = [
  { id: "dashboard", label: "Home", icon: LayoutDashboard },
  { id: "daily-log", label: "Log", icon: BookOpen },
  { id: "subjects", label: "Subjects", icon: Layers },
  { id: "schedule", label: "Schedule", icon: Clock },
  { id: "focus", label: "Focus", icon: Zap },
];

function formatDate(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  if (diff < 30) return `${Math.floor(diff / 7)}w ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatFullDate(dateStr: string) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function difficultyLabel(d: number) {
  if (d <= 2) return "Easy";
  if (d <= 3) return "Medium";
  return "Hard";
}

function difficultyColor(d: number) {
  if (d <= 2) return "var(--success)";
  if (d <= 3) return "var(--warning)";
  return "var(--error)";
}

// SRS intervals in days: index = review_count capped at 5
const SRS_INTERVALS = [0, 1, 3, 7, 14, 30];

function getNextReviewDate(entry: LearningEntry): Date | null {
  const count = entry.review_count || 0;
  if (count === 0) return new Date(0); // immediately due
  if (!entry.last_reviewed) return new Date(0);
  const interval = SRS_INTERVALS[Math.min(count, SRS_INTERVALS.length - 1)];
  const base = new Date(entry.last_reviewed);
  base.setDate(base.getDate() + interval);
  return base;
}

function isEntryDueForReview(entry: LearningEntry): boolean {
  const due = getNextReviewDate(entry);
  if (!due) return true;
  return due <= new Date();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightText(text: string, query: string) {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return text;

  const terms = [...new Set(trimmedQuery.split(/\s+/).filter(Boolean))];
  if (terms.length === 0) return text;

  const regex = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
  const segments: (string | JSX.Element)[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(regex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;

    if (start > lastIndex) {
      segments.push(text.slice(lastIndex, start));
    }

    segments.push(
      <mark
        key={`${start}-${match[0]}`}
        style={{
          background: "rgba(250, 204, 21, 0.4)",
          color: "var(--text-primary)",
          borderRadius: "3px",
          padding: "0 2px",
          fontWeight: 700,
        }}
      >
        {match[0]}
      </mark>,
    );

    lastIndex = end;
  }

  if (lastIndex < text.length) {
    segments.push(text.slice(lastIndex));
  }

  return segments.length > 0 ? segments : text;
}

function formatTimerValue(seconds: number) {
  const safeSeconds = Math.max(0, seconds || 0);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  const paddedMinutes = String(minutes).padStart(2, "0");
  const paddedSeconds = String(secs).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${paddedMinutes}:${paddedSeconds}`;
}

// ─── Toast ───
function ToastContainer({
  toasts,
}: {
  toasts: { id: number; message: string; type: string }[];
}) {
  return (
    <>
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast"
          style={{
            borderColor:
              t.type === "error"
                ? "var(--error)"
                : t.type === "info"
                  ? "var(--accent)"
                  : "var(--success)",
          }}
        >
          {t.type === "success" && (
            <CheckCircle2 size={16} style={{ color: "var(--success)" }} />
          )}
          {t.type === "error" && (
            <AlertCircle size={16} style={{ color: "var(--error)" }} />
          )}
          {t.type === "info" && (
            <Zap size={16} style={{ color: "var(--accent)" }} />
          )}
          <span style={{ color: "var(--text-primary)" }}>{t.message}</span>
        </div>
      ))}
    </>
  );
}

// ─── Heatmap ───
function Heatmap({ data }: { data: Record<string, number> }) {
  const weeks = 15;
  const cells = [];
  const today = new Date();
  const maxVal = Math.max(...Object.values(data), 1);

  for (let w = weeks - 1; w >= 0; w--) {
    for (let d = 6; d >= 0; d--) {
      const date = new Date(today);
      date.setDate(date.getDate() - (w * 7 + d));
      const ds = localDateStr(date);
      const count = data[ds] || 0;
      const intensity = count ? Math.min(count / maxVal, 1) : 0;
      const color =
        count === 0
          ? "var(--bg-tertiary)"
          : `rgba(14, 165, 233, ${0.2 + intensity * 0.8})`;
      cells.push(
        <div
          key={ds}
          className="heatmap-cell"
          style={{ background: color }}
          title={`${ds}: ${count} entries`}
        />,
      );
    }
  }

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "2px",
        maxWidth: "100%",
      }}
    >
      {cells}
    </div>
  );
}

// ─── Subject Distribution Bar ───
function SubjectBar({
  distribution,
}: {
  distribution: { name: string; count: number }[];
}) {
  const top = distribution.slice(0, 8);
  const total = top.reduce((s, d) => s + d.count, 0) || 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {top.map((d) => (
        <div
          key={d.name}
          style={{ display: "flex", alignItems: "center", gap: "8px" }}
        >
          <span
            style={{
              width: "80px",
              minWidth: "80px",
              fontSize: "12px",
              color: "var(--text-secondary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {d.name}
          </span>
          <div
            style={{
              flex: 1,
              height: "8px",
              background: "var(--bg-tertiary)",
              borderRadius: "4px",
              overflow: "hidden",
              minWidth: "60px",
            }}
          >
            <div
              style={{
                width: `${(d.count / total) * 100}%`,
                height: "100%",
                background: getSubjectColor(d.name),
                borderRadius: "4px",
                transition: "width 0.5s",
              }}
            />
          </div>
          <span
            style={{
              fontSize: "12px",
              color: "var(--text-tertiary)",
              width: "24px",
              textAlign: "right",
              flexShrink: 0,
            }}
          >
            {d.count}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Entry Card ───
function EntryCard({
  entry,
  onClick,
  onDelete,
  searchQuery = "",
}: {
  entry: LearningEntry;
  onClick: () => void;
  onDelete: (id: string) => void;
  searchQuery?: string;
}) {
  const color = getSubjectColor(entry.subject);
  const title = entry.topic.trim() || entry.subject.trim();
  const [confirming, setConfirming] = useState(false);

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirming) {
      setConfirming(true);
      return;
    }
    onDelete(entry.id);
    setConfirming(false);
  };

  return (
    <div
      className="card"
      style={{ padding: "16px", cursor: "pointer" }}
      onClick={onClick}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "8px",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "4px",
            }}
          >
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: color,
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: "12px", fontWeight: 600, color }}>
              {highlightText(entry.subject.trim(), searchQuery)}
            </span>
            {entry.topic && (
              <span style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>
                / {highlightText(entry.topic.trim(), searchQuery)}
              </span>
            )}
          </div>
          <h4
            style={{
              fontSize: "14px",
              fontWeight: 600,
              color: "var(--text-primary)",
              margin: 0,
              lineHeight: 1.4,
            }}
          >
            {highlightText(title, searchQuery)}
          </h4>
        </div>
        <button
          className="btn-ghost"
          style={{
            padding: confirming ? "4px 8px" : "4px 6px",
            color: confirming ? "var(--error)" : undefined,
          }}
          onClick={handleDelete}
          onMouseLeave={() => setConfirming(false)}
        >
          {confirming ? "Confirm?" : <Trash2 size={14} />}
        </button>
      </div>
      {entry.description && (
        <p
          style={{
            fontSize: "13px",
            color: "var(--text-secondary)",
            margin: "0 0 8px",
            lineHeight: 1.5,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {highlightText(entry.description, searchQuery)}
        </p>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            fontSize: "12px",
            color: difficultyColor(entry.difficulty),
          }}
        >
          <BarChart3 size={12} /> {difficultyLabel(entry.difficulty)}
        </span>
        {entry.review_count > 0 && (
          <span className="badge badge-accent">
            <RefreshCw size={10} /> Reviewed {entry.review_count}x
          </span>
        )}
        {entry.tags?.length > 0 &&
          entry.tags.slice(0, 2).map((tag, i) => (
            <span key={i} className="badge badge-success">
              <Tag size={10} /> {tag}
            </span>
          ))}
        <span
          style={{
            marginLeft: "auto",
            fontSize: "12px",
            color: "var(--text-tertiary)",
          }}
        >
          {formatDate(entry.date)}
        </span>
      </div>
    </div>
  );
}

// ─── Entry Detail Modal (with edit mode) ───
function EntryDetailModal({
  entry,
  onClose,
  onDelete,
  onUpdate,
  existingSubjects,
  entries,
  onIncrementReview,
  onDecrementReview,
}: {
  entry: LearningEntry;
  onClose: () => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, e: Partial<LearningEntry>) => void;
  existingSubjects: string[];
  entries: LearningEntry[];
  onIncrementReview?: (id: string) => void;
  onDecrementReview?: (id: string) => void;
}) {
  const color = getSubjectColor(entry.subject);
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(entry.subject.trim());
  const [customSubject, setCustomSubject] = useState("");
  const [description, setDescription] = useState(entry.description || "");
  const [difficulty, setDifficulty] = useState(entry.difficulty);
  const [date, setDate] = useState(entry.date);
  const [tags, setTags] = useState((entry.tags || []).join(", "));

  const subjectEntries = useMemo(
    () =>
      entries.filter(
        (item) =>
          item.subject.trim() === subject.trim() && item.id !== entry.id,
      ),
    [entries, subject, entry.id],
  );

  const availableTopics = useMemo(() => {
    const topics = [
      ...new Set(
        subjectEntries.map((item) => item.topic.trim()).filter(Boolean),
      ),
    ];

    if (entry.topic.trim() && !topics.includes(entry.topic.trim())) {
      topics.unshift(entry.topic.trim());
    }

    return topics;
  }, [subjectEntries, entry.topic]);

  const [topicSelectValue, setTopicSelectValue] = useState(
    entry.topic.trim() && availableTopics.includes(entry.topic.trim())
      ? entry.topic.trim()
      : "__custom",
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [customTopic, setCustomTopic] = useState(
    entry.topic.trim() && !availableTopics.includes(entry.topic.trim())
      ? entry.topic.trim()
      : "",
  );

  useEffect(() => {
    if (!editing) {
      setSubject(entry.subject.trim());
      setDescription(entry.description || "");
      setDifficulty(entry.difficulty);
      setDate(entry.date);
      setTags((entry.tags || []).join(", "));
      setCustomSubject("");

      const currentTopic = entry.topic.trim();
      if (currentTopic && availableTopics.includes(currentTopic)) {
        setTopicSelectValue(currentTopic);
        setCustomTopic("");
      } else if (availableTopics.length > 0) {
        setTopicSelectValue(availableTopics[0]);
        setCustomTopic("");
      } else {
        setTopicSelectValue("__custom");
        setCustomTopic(currentTopic);
      }
    }
  }, [entry, editing, availableTopics]);

  useEffect(() => {
    if (topicSelectValue === "__custom") return;

    if (availableTopics.length === 0) {
      setTopicSelectValue("__custom");
      setCustomTopic("");
      return;
    }

    if (!availableTopics.includes(topicSelectValue)) {
      setTopicSelectValue(availableTopics[0]);
      setCustomTopic("");
    }
  }, [availableTopics, topicSelectValue]);

  const handleSave = () => {
    const finalSubject =
      subject === "__custom" ? customSubject.trim() : subject;
    const finalTopic =
      topicSelectValue === "__custom"
        ? customTopic.trim()
        : topicSelectValue.trim();

    if (!finalSubject) return;
    onUpdate(entry.id, {
      subject: finalSubject,
      topic: finalTopic,
      description,
      difficulty,
      date,
      tags: tags
        ? tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
    });
    setEditing(false);
  };

  const handleCancelEdit = () => {
    setSubject(entry.subject.trim());
    setDescription(entry.description || "");
    setDifficulty(entry.difficulty);
    setDate(entry.date);
    setTags((entry.tags || []).join(", "));
    setCustomSubject("");

    const currentTopic = entry.topic.trim();
    if (currentTopic && availableTopics.includes(currentTopic)) {
      setTopicSelectValue(currentTopic);
      setCustomTopic("");
    } else if (availableTopics.length > 0) {
      setTopicSelectValue(availableTopics[0]);
      setCustomTopic("");
    } else {
      setTopicSelectValue("__custom");
      setCustomTopic(currentTopic);
    }

    setEditing(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          padding: "0",
          maxWidth: "600px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-primary)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            {!editing && (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "6px",
                  }}
                >
                  <span
                    style={{
                      width: "10px",
                      height: "10px",
                      borderRadius: "50%",
                      background: color,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: "13px", fontWeight: 600, color }}>
                    {entry.subject.trim()}
                  </span>
                  {entry.topic && (
                    <>
                      <span
                        style={{
                          fontSize: "12px",
                          color: "var(--text-tertiary)",
                        }}
                      >
                        /
                      </span>
                      <span
                        style={{
                          fontSize: "13px",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {entry.topic.trim()}
                      </span>
                    </>
                  )}
                </div>
                <h2
                  style={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "var(--text-primary)",
                    margin: 0,
                    lineHeight: 1.3,
                  }}
                >
                  {entry.topic.trim() || entry.subject.trim()}
                </h2>
              </>
            )}
            {editing && (
              <h2
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <Pencil size={18} style={{ color: "var(--accent)" }} /> Edit
                Entry
              </h2>
            )}
          </div>
          <div style={{ display: "flex", gap: "4px", flexShrink: 0 }}>
            {!editing && (
              <button
                className="btn-ghost"
                onClick={() => setEditing(true)}
                style={{ padding: "4px 8px" }}
              >
                <Pencil size={16} style={{ color: "var(--accent)" }} />
              </button>
            )}
            <button
              className="btn-ghost"
              onClick={onClose}
              style={{ padding: "4px" }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          style={{
            padding: "20px 24px",
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            overflowY: "auto",
            flex: 1,
          }}
        >
          {!editing ? (
            <>
              {/* Meta row */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "16px",
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 500,
                      color: "var(--text-tertiary)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      display: "block",
                      marginBottom: "4px",
                    }}
                  >
                    Difficulty
                  </span>
                  <span
                    style={{
                      fontSize: "16px",
                      fontWeight: 600,
                      color: difficultyColor(entry.difficulty),
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <BarChart3 size={16} /> {difficultyLabel(entry.difficulty)}{" "}
                    ({entry.difficulty}/5)
                  </span>
                </div>
                <div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 500,
                      color: "var(--text-tertiary)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      display: "block",
                      marginBottom: "4px",
                    }}
                  >
                    Reviews
                  </span>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <button
                      className="btn-ghost"
                      onClick={() => onDecrementReview?.(entry.id)}
                      style={{ padding: "4px 6px", minWidth: "28px" }}
                      title="Remove review"
                    >
                      -
                    </button>
                    <span
                      style={{
                        fontSize: "16px",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        minWidth: "40px",
                        justifyContent: "center",
                      }}
                    >
                      <RefreshCw size={14} style={{ color: "var(--accent)" }} />{" "}
                      {entry.review_count || 0}
                    </span>
                    <button
                      className="btn-ghost"
                      onClick={() => onIncrementReview?.(entry.id)}
                      style={{ padding: "4px 6px", minWidth: "28px" }}
                      title="Add review"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 500,
                      color: "var(--text-tertiary)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      display: "block",
                      marginBottom: "4px",
                    }}
                  >
                    Date
                  </span>
                  <span
                    style={{
                      fontSize: "14px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                    }}
                  >
                    {formatFullDate(entry.date)}
                  </span>
                </div>
              </div>

              {/* Description */}
              {entry.description && (
                <div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 500,
                      color: "var(--text-tertiary)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      display: "block",
                      marginBottom: "8px",
                    }}
                  >
                    Notes
                  </span>
                  <div
                    style={{
                      padding: "14px 16px",
                      borderRadius: "10px",
                      background: "var(--bg-secondary)",
                      fontSize: "14px",
                      color: "var(--text-secondary)",
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {entry.description}
                  </div>
                </div>
              )}

              {/* Tags */}
              {entry.tags?.length > 0 && (
                <div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 500,
                      color: "var(--text-tertiary)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      display: "block",
                      marginBottom: "8px",
                    }}
                  >
                    Tags
                  </span>
                  <div
                    style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}
                  >
                    {entry.tags.map((tag, i) => (
                      <span key={i} className="badge badge-accent">
                        <Tag size={10} /> {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Last reviewed */}
              {entry.last_reviewed && (
                <div
                  style={{ fontSize: "12px", color: "var(--text-tertiary)" }}
                >
                  Last reviewed:{" "}
                  {new Date(entry.last_reviewed).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Edit form */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "12px",
                }}
              >
                <div>
                  <label
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      marginBottom: "6px",
                      display: "block",
                    }}
                  >
                    Subject *
                  </label>
                  <select
                    className="input-field"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  >
                    <option value="__custom">+ New Subject</option>
                    {existingSubjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {subject === "__custom" && (
                    <input
                      className="input-field"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      placeholder="New subject name"
                      style={{ marginTop: "8px" }}
                      maxLength={100}
                      autoFocus
                    />
                  )}
                </div>
                <div>
                  <label
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      marginBottom: "6px",
                      display: "block",
                    }}
                  >
                    Topic
                  </label>

                  <select
                    className="input-field"
                    value={topicSelectValue}
                    onChange={(e) => {
                      setTopicSelectValue(e.target.value);
                      if (e.target.value === "__custom") {
                        setCustomTopic("");
                      }
                    }}
                  >
                    <option value="__custom">+ New Topic</option>
                    {availableTopics.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                  </select>
                  {topicSelectValue === "__custom" && (
                    <input
                      className="input-field"
                      value={customTopic}
                      onChange={(e) => setCustomTopic(e.target.value)}
                      placeholder="New topic name"
                      style={{ marginTop: "8px" }}
                      maxLength={200}
                      autoFocus
                    />
                  )}
                </div>
              </div>
              <div>
                <label
                  style={{
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "var(--text-secondary)",
                    marginBottom: "6px",
                    display: "block",
                  }}
                >
                  Description
                </label>
                <textarea
                  className="input-field"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key points, notes..."
                  rows={3}
                  maxLength={5000}
                  style={{ resize: "vertical" }}
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "12px",
                }}
              >
                <div>
                  <label
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      marginBottom: "6px",
                      display: "block",
                    }}
                  >
                    Difficulty (1-5)
                  </label>
                  <input
                    className="input-field"
                    type="number"
                    min={1}
                    max={5}
                    value={difficulty}
                    onChange={(e) => setDifficulty(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      marginBottom: "6px",
                      display: "block",
                    }}
                  >
                    Date
                  </label>
                  <input
                    className="input-field"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      marginBottom: "6px",
                      display: "block",
                    }}
                  >
                    Tags (comma sep)
                  </label>
                  <input
                    className="input-field"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="paper, pinned"
                    maxLength={500}
                  />
                </div>
              </div>
            </>
          )}

          {/* Footer actions */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: "1px solid var(--border-primary)",
              paddingTop: "16px",
            }}
          >
            {!editing ? (
              <button
                className="btn-ghost"
                style={{ color: confirmingDelete ? "var(--error)" : undefined }}
                onClick={() => {
                  if (!confirmingDelete) {
                    setConfirmingDelete(true);
                    return;
                  }
                  onDelete(entry.id);
                  onClose();
                }}
                onMouseLeave={() => setConfirmingDelete(false)}
              >
                <Trash2 size={14} />{" "}
                {confirmingDelete ? "Confirm Delete" : "Delete Entry"}
              </button>
            ) : (
              <button className="btn-ghost" onClick={handleCancelEdit}>
                Cancel
              </button>
            )}
            {editing && (
              <button className="btn-primary" onClick={handleSave}>
                <Save size={16} /> Save Changes
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Subject Card ───
function SubjectCard({
  info,
  onClick,
  onDelete,
}: {
  info: SubjectInfo;
  onClick: () => void;
  onDelete: () => Promise<void>;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const color = getSubjectColor(info.name);
  return (
    <div
      className="card card-hover"
      style={{ padding: "20px", cursor: "pointer" }}
      onClick={onClick}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "12px",
        }}
      >
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "10px",
            background: color + "20",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <BookOpen size={18} style={{ color }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3
            style={{
              fontSize: "15px",
              fontWeight: 600,
              color: "var(--text-primary)",
              margin: 0,
            }}
          >
            {info.name}
          </h3>
          {info.lastStudied ? (
            <span
              style={{
                fontSize: "12px",
                color: info.isNeglected
                  ? "var(--warning)"
                  : "var(--text-tertiary)",
              }}
            >
              {info.isNeglected && (
                <AlertCircle
                  size={10}
                  style={{
                    display: "inline",
                    verticalAlign: "middle",
                    marginRight: "2px",
                  }}
                />
              )}
              {formatDate(info.lastStudied)}
            </span>
          ) : (
            <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
              No entries yet
            </span>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: "16px", marginBottom: "12px" }}>
        <div>
          <span
            style={{
              fontSize: "18px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {info.entryCount}
          </span>
          <span
            style={{
              fontSize: "11px",
              color: "var(--text-tertiary)",
              marginLeft: "4px",
            }}
          >
            entries
          </span>
        </div>
        <div>
          <span
            style={{
              fontSize: "18px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {info.topicCount}
          </span>
          <span
            style={{
              fontSize: "11px",
              color: "var(--text-tertiary)",
              marginLeft: "4px",
            }}
          >
            topics
          </span>
        </div>
      </div>

      {info.topics.length > 0 && (
        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
          {info.topics.slice(0, 3).map((t) => (
            <span
              key={t}
              className="badge badge-accent"
              style={{ fontSize: "11px" }}
            >
              {t}
            </span>
          ))}
          {info.topics.length > 3 && (
            <span
              className="badge"
              style={{
                fontSize: "11px",
                background: "var(--bg-tertiary)",
                color: "var(--text-tertiary)",
              }}
            >
              +{info.topics.length - 3}
            </span>
          )}
        </div>
      )}
      {info.entryCount === 0 && (
        <button
          className="btn-ghost"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            marginTop: "12px",
            padding: "4px 6px",
            color: confirmingDelete ? "var(--error)" : "var(--text-tertiary)",
          }}
          aria-label={`${confirmingDelete ? "Confirm deletion of" : "Delete"} subject ${info.name}`}
          onClick={(event) => {
            event.stopPropagation();
            if (confirmingDelete) {
              void onDelete();
              setConfirmingDelete(false);
            } else {
              setConfirmingDelete(true);
            }
          }}
          onMouseLeave={() => setConfirmingDelete(false)}
        >
          {confirmingDelete ? "Confirm delete?" : <><Trash2 size={14} /> Delete subject</>}
        </button>
      )}
    </div>
  );
}

// ─── Subject Topics Modal (scrollable) ───
function SubjectTopicsModal({
  subjectName,
  entries,
  onClose,
  onTopicClick,
}: {
  subjectName: string;
  entries: LearningEntry[];
  onClose: () => void;
  onTopicClick: (topicName: string, topicEntries: LearningEntry[]) => void;
}) {
  const color = getSubjectColor(subjectName);
  const topicGroups = useMemo(() => {
    const groups: Record<string, LearningEntry[]> = {};
    entries.forEach((e) => {
      const key = e.topic.trim() || "General";
      if (!groups[key]) groups[key] = [];
      groups[key].push(e);
    });
    return Object.entries(groups).sort((a, b) => b[1].length - a[1].length);
  }, [entries]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          padding: "0",
          maxWidth: "680px",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Fixed header */}
        <div
          style={{
            padding: "24px 24px 20px",
            borderBottom: "1px solid var(--border-primary)",
            flexShrink: 0,
            background: `linear-gradient(135deg, ${color}10 0%, transparent 60%)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <button
              className="btn-ghost"
              onClick={onClose}
              style={{ padding: "4px 8px", borderRadius: "8px" }}
            >
              <ArrowLeft size={18} />
            </button>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                background: color + "25",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <BookOpen size={20} style={{ color }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  margin: 0,
                }}
              >
                {subjectName}
              </h2>
              <span
                style={{ fontSize: "13px", color: "var(--text-secondary)" }}
              >
                {topicGroups.length} topics, {entries.length} entries
              </span>
            </div>
            <button
              className="btn-ghost"
              onClick={onClose}
              style={{ padding: "4px" }}
            >
              <X size={20} />
            </button>
          </div>

          {/* Quick stats bar */}
          <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--text-secondary)",
              }}
            >
              <BarChart3 size={14} style={{ color }} />
              Avg difficulty:{" "}
              {entries.length
                ? (
                    entries.reduce((s, e) => s + (e.difficulty || 3), 0) /
                    entries.length
                  ).toFixed(1)
                : 0}
              /5
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--text-secondary)",
              }}
            >
              <RefreshCw size={14} style={{ color: "var(--accent)" }} />
              {entries.reduce((s, e) => s + (e.review_count || 0), 0)} total
              reviews
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--text-secondary)",
              }}
            >
              <CalendarDays size={14} style={{ color: "var(--warning)" }} />
              {entries.length
                ? formatDate(
                    entries.reduce(
                      (latest, e) => (e.date > latest ? e.date : latest),
                      "",
                    ),
                  )
                : "No entries"}
            </div>
          </div>
        </div>

        {/* Scrollable topics list */}
        <div
          style={{
            padding: "16px 24px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            overflowY: "auto",
            flex: 1,
            minHeight: 0,
          }}
        >
          {topicGroups.map(([topicName, topicEntries]) => {
            const totalReviews = topicEntries.reduce(
              (s, e) => s + (e.review_count || 0),
              0,
            );
            const avgDiff = topicEntries.length
              ? Math.round(
                  (topicEntries.reduce((s, e) => s + (e.difficulty || 3), 0) /
                    topicEntries.length) *
                    10,
                ) / 10
              : 3;
            const lastDate = topicEntries.reduce(
              (latest, e) => (e.date > latest ? e.date : latest),
              "",
            );
            return (
              <div
                key={topicName}
                className="card card-hover"
                style={{
                  padding: "16px 18px",
                  cursor: "pointer",
                  overflow: "visible",
                  display: "flex",
                  alignItems: "center",
                  gap: "14px",
                  width: "100%",
                  boxSizing: "border-box",
                }}
                onClick={() => onTopicClick(topicName, topicEntries)}
              >
                <div
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "10px",
                    background: color + "18",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <BookMarked size={18} style={{ color }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4
                    style={{
                      fontSize: "15px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      margin: 0,
                      wordBreak: "break-word",
                    }}
                  >
                    {topicName}
                  </h4>
                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      marginTop: "4px",
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        color: "var(--text-tertiary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <BookOpen size={12} /> {topicEntries.length} entries
                    </span>
                    <span
                      style={{
                        fontSize: "12px",
                        color: difficultyColor(avgDiff),
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <BarChart3 size={12} /> {difficultyLabel(avgDiff)}
                    </span>
                    {totalReviews > 0 && (
                      <span
                        style={{
                          fontSize: "12px",
                          color: "var(--accent)",
                          display: "flex",
                          alignItems: "center",
                          gap: "4px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <RefreshCw size={12} /> {totalReviews} reviews
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: "12px",
                        color: "var(--text-tertiary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <CalendarDays size={12} /> {formatDate(lastDate)}
                    </span>
                  </div>
                </div>
                <ChevronRight
                  size={18}
                  style={{ color: "var(--text-tertiary)", flexShrink: 0 }}
                />
              </div>
            );
          })}
          {topicGroups.length === 0 && (
            <div
              style={{
                textAlign: "center",
                padding: "32px",
                color: "var(--text-tertiary)",
              }}
            >
              <BookMarked size={32} style={{ marginBottom: "8px" }} />
              <p style={{ margin: 0 }}>No topics found</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Topic Entries Modal (popup when clicking a topic) ───
function TopicEntriesModal({
  topicName,
  entries,
  subjectColor,
  subjectName,
  searchQuery = "",
  onClose,
  onBack,
  onEntryClick,
}: {
  topicName: string;
  entries: LearningEntry[];
  subjectColor: string;
  subjectName: string;
  searchQuery?: string;
  onClose: () => void;
  onBack: () => void;
  onEntryClick: (entry: LearningEntry) => void;
}) {
  const totalReviews = entries.reduce((s, e) => s + (e.review_count || 0), 0);
  const avgDifficulty = entries.length
    ? Math.round(
        (entries.reduce((s, e) => s + (e.difficulty || 3), 0) /
          entries.length) *
          10,
      ) / 10
    : 3;
  const lastDate = entries.reduce(
    (latest, e) => (e.date > latest ? e.date : latest),
    "",
  );
  const uniqueDates = [...new Set(entries.map((e) => e.date))].length;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          padding: "0",
          maxWidth: "680px",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Fixed header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-primary)",
            flexShrink: 0,
            background: `linear-gradient(135deg, ${subjectColor}10 0%, transparent 60%)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <button
              className="btn-ghost"
              onClick={onBack}
              style={{ padding: "4px 8px", borderRadius: "8px" }}
            >
              <ArrowLeft size={18} />
            </button>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                background: subjectColor + "25",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <BookMarked size={20} style={{ color: subjectColor }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  margin: 0,
                }}
              >
                {topicName}
              </h2>
              <span
                style={{ fontSize: "13px", color: "var(--text-secondary)" }}
              >
                {subjectName} / {entries.length} entries
              </span>
            </div>
            <button
              className="btn-ghost"
              onClick={onClose}
              style={{ padding: "4px" }}
            >
              <X size={20} />
            </button>
          </div>

          {/* Stats row */}
          <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--text-secondary)",
              }}
            >
              <BarChart3 size={14} style={{ color: subjectColor }} />
              Avg difficulty: {avgDifficulty}/5
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--text-secondary)",
              }}
            >
              <RefreshCw size={14} style={{ color: "var(--accent)" }} />
              {totalReviews} reviews
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--text-secondary)",
              }}
            >
              <CalendarDays size={14} style={{ color: "var(--warning)" }} />
              {uniqueDates} active days, last {formatDate(lastDate)}
            </div>
          </div>
        </div>

        {/* Scrollable entries list */}
        <div
          style={{
            padding: "16px 24px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            overflowY: "auto",
            flex: 1,
            minHeight: 0,
          }}
        >
          {entries.map((entry) => (
            <div
              key={entry.id}
              onClick={() => onEntryClick(entry)}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "12px",
                padding: "14px 16px",
                borderRadius: "10px",
                background: "var(--bg-secondary)",
                cursor: "pointer",
                transition: "background 0.15s, box-shadow 0.15s",
                border: "1px solid transparent",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--bg-tertiary)";
                e.currentTarget.style.borderColor = "var(--border-primary)";
                e.currentTarget.style.boxShadow = "var(--shadow-sm)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "var(--bg-secondary)";
                e.currentTarget.style.borderColor = "transparent";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              {/* Date column */}
              <div style={{ flexShrink: 0, width: "72px" }}>
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                  }}
                >
                  {new Date(entry.date + "T00:00:00").toLocaleDateString(
                    "en-US",
                    { month: "short", day: "numeric" },
                  )}
                </div>
                <div
                  style={{ fontSize: "11px", color: "var(--text-tertiary)" }}
                >
                  {new Date(entry.date + "T00:00:00").toLocaleDateString(
                    "en-US",
                    { year: "numeric" },
                  )}
                </div>
              </div>

              {/* Content */}
              <div style={{ flex: 1, minWidth: 0 }}>
                {entry.description && (
                  <div
                    style={{
                      fontSize: "13px",
                      color: "var(--text-secondary)",
                      lineHeight: 1.5,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {highlightText(entry.description, searchQuery)}
                  </div>
                )}
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    marginTop: "4px",
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  <span
                    style={{
                      fontSize: "11px",
                      color: difficultyColor(entry.difficulty),
                      display: "flex",
                      alignItems: "center",
                      gap: "3px",
                    }}
                  >
                    <BarChart3 size={10} /> {difficultyLabel(entry.difficulty)}
                  </span>
                  {entry.review_count > 0 && (
                    <span
                      style={{
                        fontSize: "11px",
                        color: "var(--accent)",
                        display: "flex",
                        alignItems: "center",
                        gap: "3px",
                      }}
                    >
                      <RefreshCw size={10} /> {entry.review_count}x
                    </span>
                  )}
                  {entry.tags?.slice(0, 3).map((tag, i) => (
                    <span
                      key={i}
                      className="badge badge-accent"
                      style={{ fontSize: "10px", padding: "1px 6px" }}
                    >
                      <Tag size={8} /> {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Edit hint */}
              <Pencil
                size={14}
                style={{
                  color: "var(--text-tertiary)",
                  flexShrink: 0,
                  marginTop: "2px",
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Add Entry Modal ───
function AddEntryModal({
  onClose,
  onSave,
  existingSubjects,
  entries,
  sessionSeconds = 0,
}: {
  onClose: () => void;
  onSave: (e: Partial<LearningEntry>) => void;
  existingSubjects: string[];
  entries: LearningEntry[];
  sessionSeconds?: number;
}) {
  const getToday = () => localDateStr();
  const [subject, setSubject] = useState(existingSubjects[0] || "__custom");
  const [customSubject, setCustomSubject] = useState("");
  const [topicSelectValue, setTopicSelectValue] = useState("__new");
  const [customTopic, setCustomTopic] = useState("");
  const sessionNote =
    sessionSeconds > 0
      ? `[Studied for ${formatTimerValue(sessionSeconds)}]\n`
      : "";
  const [description, setDescription] = useState(sessionNote);
  const [difficulty, setDifficulty] = useState(3);
  const [date, setDate] = useState(getToday());
  const [tags, setTags] = useState("");

  const selectedSubjectEntries = useMemo(() => {
    const normalizedSubject = subject === "__custom" ? "" : subject;

    if (!normalizedSubject) return [];

    return entries.filter(
      (entry) => entry.subject.trim() === normalizedSubject,
    );
  }, [entries, subject]);

  const availableTopics = useMemo(() => {
    return [
      ...new Set(
        selectedSubjectEntries
          .map((entry) => entry.topic.trim())
          .filter(Boolean),
      ),
    ];
  }, [selectedSubjectEntries]);

  useEffect(() => {
    setCustomSubject("");
    setTopicSelectValue("__new");
    setCustomTopic("");
    setDescription("");
    setDifficulty(3);
    setDate(getToday());
    setTags("");
  }, [subject]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalSubject =
      subject === "__custom" ? customSubject.trim() : subject;
    const finalTopic =
      topicSelectValue === "__new"
        ? customTopic.trim()
        : topicSelectValue.trim();

    if (!finalSubject) return;

    onSave({
      subject: finalSubject,
      topic: finalTopic,
      description,
      difficulty,
      date,
      tags: tags
        ? tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
      review_count: 0,
    });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: "24px", overflowY: "auto" }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <h2 style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
            Add Study Entry
          </h2>
          <button className="btn-ghost" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "16px" }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
            }}
          >
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Subject *
              </label>
              <select
                className="input-field"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="__custom">+ New Subject</option>
                {existingSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {subject === "__custom" && (
                <input
                  className="input-field"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="New subject name"
                  style={{ marginTop: "8px" }}
                  maxLength={100}
                  autoFocus
                />
              )}
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Topic
              </label>
              <select
                className="input-field"
                value={topicSelectValue}
                onChange={(e) => {
                  setTopicSelectValue(e.target.value);
                  if (e.target.value === "__new") {
                    setCustomTopic("");
                  }
                }}
              >
                <option value="__new">+ New Topic</option>
                {availableTopics.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
              {topicSelectValue === "__new" && (
                <input
                  className="input-field"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="New topic name"
                  style={{ marginTop: "8px" }}
                  maxLength={200}
                  autoFocus
                />
              )}
            </div>
          </div>
          <div>
            <label
              style={{
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--text-secondary)",
                marginBottom: "6px",
                display: "block",
              }}
            >
              Description
            </label>
            <textarea
              className="input-field"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key points, notes..."
              rows={3}
              maxLength={5000}
              style={{ resize: "vertical" }}
            />
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: "12px",
            }}
          >
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Difficulty (1-5)
              </label>
              <input
                className="input-field"
                type="number"
                min={1}
                max={5}
                value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value))}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Date
              </label>
              <input
                className="input-field"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Tags (comma sep)
              </label>
              <input
                className="input-field"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="paper, pinned"
                maxLength={500}
              />
            </div>
          </div>
          <div
            style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}
          >
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={
                !subject || (subject === "__custom" && !customSubject.trim())
              }
            >
              <Plus size={16} /> Add Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Add Goal Modal ───
function AddGoalModal({
  onClose,
  onSave,
  existingSubjects,
  entries,
}: {
  onClose: () => void;
  onSave: (g: Partial<LearningGoal>) => void;
  existingSubjects: string[];
  entries?: LearningEntry[];
}) {
  const [subject, setSubject] = useState(existingSubjects[0] || "");
  const [description, setDescription] = useState("");
  const [targetEntries, setTargetEntries] = useState(10);
  const [targetDate, setTargetDate] = useState("");
  const [selectionMode, setSelectionMode] = useState<"manual" | "from-entries">(
    "manual",
  );
  const [selectedEntry, setSelectedEntry] = useState<LearningEntry | null>(
    null,
  );

  const filteredEntries = useMemo(() => {
    return (entries || []).filter(
      (e) => !subject || e.subject.trim() === subject,
    );
  }, [entries, subject]);

  const canSubmit =
    selectionMode === "manual"
      ? description.trim().length > 0
      : Boolean(selectedEntry);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    let finalDescription = description.trim();
    if (selectionMode === "from-entries" && selectedEntry) {
      finalDescription = `Study ${selectedEntry.subject.trim()} - ${selectedEntry.topic.trim() || "General"}`;
    }

    onSave({
      subject,
      goal_description: finalDescription,
      target_entries: Math.max(1, targetEntries || 1),
      current_entries: 0,
      target_date: targetDate || null,
      status: "active",
    });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content goal-modal-shell"
        onClick={(e) => e.stopPropagation()}
        style={{ overflowY: "auto" }}
      >
        <div className="goal-modal-hero">
          <div
            style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}
          >
            <div className="goal-modal-icon">
              <Target size={18} />
            </div>
            <div>
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <h2 style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                  New goal
                </h2>
                <span className="badge badge-accent">Modern flow</span>
              </div>
              <p
                style={{
                  fontSize: "13px",
                  color: "var(--text-secondary)",
                  margin: "4px 0 0",
                  lineHeight: 1.45,
                }}
              >
                Shape a clear target in a few guided steps and keep your
                momentum visible.
              </p>
            </div>
          </div>
          <button className="btn-ghost goal-modal-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <form
          onSubmit={handleSubmit}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
            padding: "24px",
          }}
        >
          <div>
            <label
              style={{
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--text-secondary)",
                marginBottom: "6px",
                display: "block",
              }}
            >
              Subject
            </label>
            <select
              className="input-field"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setSelectedEntry(null);
              }}
            >
              <option value="">Select a subject...</option>
              {existingSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="goal-modal-section">
            <div className="goal-modal-grid">
              <button
                type="button"
                className={`goal-modal-option ${selectionMode === "manual" ? "goal-modal-option-active" : ""}`}
                onClick={() => {
                  setSelectionMode("manual");
                  setSelectedEntry(null);
                }}
              >
                <div style={{ fontWeight: 700 }}>Manual goal</div>
                <div style={{ fontSize: "12px", opacity: 0.8 }}>
                  Write a fresh target from scratch.
                </div>
              </button>
              {filteredEntries.length > 0 && (
                <button
                  type="button"
                  className={`goal-modal-option ${selectionMode === "from-entries" ? "goal-modal-option-active" : ""}`}
                  onClick={() => setSelectionMode("from-entries")}
                >
                  <div style={{ fontWeight: 700 }}>
                    From entries ({filteredEntries.length})
                  </div>
                  <div style={{ fontSize: "12px", opacity: 0.8 }}>
                    Turn a recent study entry into a follow-up goal.
                  </div>
                </button>
              )}
            </div>
            <div className="goal-modal-card">
              {selectionMode === "manual" ? (
                <>
                  <strong style={{ color: "var(--accent)" }}>
                    Manual mode
                  </strong>
                  <div
                    style={{ marginTop: "4px", color: "var(--text-secondary)" }}
                  >
                    Write a goal you can act on immediately, such as “Revise 8
                    Constitution questions”.
                  </div>
                </>
              ) : (
                <>
                  <strong style={{ color: "var(--accent)" }}>
                    Entry-based mode
                  </strong>
                  <div
                    style={{ marginTop: "4px", color: "var(--text-secondary)" }}
                  >
                    Choose a recent entry and turn it into your next focused
                    target.
                  </div>
                </>
              )}
            </div>
          </div>

          {selectionMode === "manual" ? (
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Description *
              </label>
              <textarea
                className="input-field"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What do you want to achieve?"
                rows={3}
                maxLength={1000}
                autoFocus
              />
            </div>
          ) : (
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Select Entry
              </label>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  maxHeight: "300px",
                  overflowY: "auto",
                  paddingRight: "2px",
                }}
              >
                {filteredEntries.length > 0 ? (
                  filteredEntries.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setSelectedEntry(e)}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "8px",
                        textAlign: "left",
                        border:
                          selectedEntry?.id === e.id
                            ? "2px solid var(--accent)"
                            : "1px solid var(--border-primary)",
                        background:
                          selectedEntry?.id === e.id
                            ? "var(--accent-light)"
                            : "var(--bg-secondary)",
                        cursor: "pointer",
                        transition: "all 0.15s",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 600,
                          color: "var(--text-primary)",
                        }}
                      >
                        {e.subject.trim()} - {e.topic.trim() || "General"}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--text-tertiary)",
                          marginTop: "2px",
                        }}
                      >
                        {e.date}
                      </div>
                    </button>
                  ))
                ) : (
                  <div
                    style={{
                      fontSize: "13px",
                      color: "var(--text-tertiary)",
                      padding: "20px",
                      textAlign: "center",
                    }}
                  >
                    No entries for this subject
                  </div>
                )}
              </div>
            </div>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
            }}
          >
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Target Entries
              </label>
              <input
                className="input-field"
                type="number"
                value={targetEntries}
                onChange={(e) =>
                  setTargetEntries(Math.max(1, Number(e.target.value) || 1))
                }
                min={1}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Target Date
              </label>
              <input
                className="input-field"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>
          <div className="goal-modal-preview">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                marginBottom: "8px",
              }}
            >
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "var(--accent)",
                }}
              >
                Preview
              </span>
              <span className="badge badge-success">Ready to save</span>
            </div>
            <div
              style={{
                fontSize: "14px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              {selectionMode === "manual"
                ? description.trim() || "Your goal title will appear here"
                : selectedEntry
                  ? `${selectedEntry.subject.trim()} - ${selectedEntry.topic.trim() || "General"}`
                  : "Select an entry to turn into a goal"}
            </div>
            <div
              style={{
                fontSize: "12px",
                color: "var(--text-secondary)",
                marginTop: "6px",
              }}
            >
              Target: {Math.max(1, targetEntries || 1)} entries
              {targetDate ? ` • by ${targetDate}` : ""}
            </div>
          </div>
          <div
            style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}
          >
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={!canSubmit}>
              <Plus size={16} /> Add Goal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Review Page ───
function ReviewPage({
  entries,
  onIncrementReview,
}: {
  entries: LearningEntry[];
  onIncrementReview?: (id: string) => void;
}) {
  const [subjectFilter, setSubjectFilter] = useState("");
  const [showAnswer, setShowAnswer] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [sessionDone, setSessionDone] = useState<Set<string>>(new Set());
  const [sessionStarted, setSessionStarted] = useState(false);

  const allSubjects = useMemo(
    () => [...new Set(entries.map((e) => e.subject.trim()))].sort(),
    [entries],
  );

  // Sort: SRS-due first, then by oldest last_reviewed, then by difficulty desc
  const queue = useMemo(() => {
    let pool = entries.filter((e) => !sessionDone.has(e.id));
    if (subjectFilter)
      pool = pool.filter((e) => e.subject.trim() === subjectFilter);
    return pool.sort((a, b) => {
      const aDue = isEntryDueForReview(a);
      const bDue = isEntryDueForReview(b);
      if (aDue !== bDue) return aDue ? -1 : 1;
      const aNext = getNextReviewDate(a)?.getTime() ?? 0;
      const bNext = getNextReviewDate(b)?.getTime() ?? 0;
      if (aNext !== bNext) return aNext - bNext;
      return (b.difficulty || 3) - (a.difficulty || 3);
    });
  }, [entries, subjectFilter, sessionDone]);

  const current =
    queue[Math.min(currentIdx, Math.max(queue.length - 1, 0))] || null;
  const color = current ? getSubjectColor(current.subject) : "var(--accent)";
  const reviewed = sessionDone.size;
  const sessionPoolSize = queue.length + reviewed;
  const completionPercent =
    sessionPoolSize > 0 ? (reviewed / sessionPoolSize) * 100 : 0;

  const handleKnew = () => {
    if (!current) return;
    onIncrementReview?.(current.id);
    setSessionDone((prev) => new Set([...prev, current.id]));
    setShowAnswer(false);
    if (currentIdx >= queue.length - 1) setCurrentIdx(0);
  };

  const handleSkip = () => {
    if (!current) return;
    setSessionDone((prev) => new Set([...prev, current.id]));
    setShowAnswer(false);
    if (currentIdx >= queue.length - 1) setCurrentIdx(0);
  };

  const handleRestart = () => {
    setSessionDone(new Set());
    setCurrentIdx(0);
    setShowAnswer(false);
    setSessionStarted(false);
  };

  // Landing screen
  if (!sessionStarted) {
    const neverReviewed = entries.filter(
      (e) => (e.review_count || 0) === 0,
    ).length;
    void neverReviewed;
    const dueToday = entries.filter(isEntryDueForReview).length;
    const reviewedOnce = entries.filter(
      (e) => (e.review_count || 0) >= 1,
    ).length;
    const dueTodayEntries = entries.filter(isEntryDueForReview).slice(0, 6);
    return (
      <div
        className="desktop-page-bottom-padding"
        style={{ display: "flex", flexDirection: "column", gap: "20px" }}
      >
        <div
          className="card"
          style={{
            padding: "18px 20px",
            background:
              dueToday > 0
                ? "linear-gradient(135deg, rgba(239,68,68,0.08), rgba(245,158,11,0.06))"
                : "linear-gradient(135deg, rgba(16,185,129,0.08), rgba(14,165,233,0.06))",
            border: dueToday > 0 ? "1px solid rgba(239,68,68,0.22)" : undefined,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h1
                style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 4px" }}
              >
                Review
              </h1>
              <p
                style={{
                  fontSize: "14px",
                  color: "var(--text-secondary)",
                  margin: 0,
                }}
              >
                Spaced repetition — sharpen recall with short, focused sessions.
              </p>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 10px",
                borderRadius: "999px",
                background: "var(--bg-secondary)",
                color: dueToday > 0 ? "var(--error)" : "var(--success)",
                fontSize: "13px",
                fontWeight: 700,
              }}
            >
              <RefreshCw size={14} />
              {dueToday > 0 ? `${dueToday} due now` : "All caught up"}
            </div>
          </div>
        </div>

        {/* Stats row */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
            gap: "10px",
          }}
        >
          {[
            {
              label: "Total Entries",
              value: entries.length,
              color: "var(--accent)",
              icon: BookOpen,
            },
            {
              label: "Due Today (SRS)",
              value: dueToday,
              color: dueToday > 0 ? "var(--error)" : "var(--success)",
              icon: dueToday > 0 ? AlertCircle : CheckCircle2,
            },
            {
              label: "Reviewed Once+",
              value: reviewedOnce,
              color: "var(--success)",
              icon: CheckCircle2,
            },
            {
              label: "Subjects",
              value: allSubjects.length,
              color: "var(--warning)",
              icon: Layers,
            },
          ].map((s) => (
            <div
              key={s.label}
              className="stat-card"
              style={{ padding: "14px" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  marginBottom: "6px",
                }}
              >
                <s.icon size={13} style={{ color: s.color, flexShrink: 0 }} />
                <span
                  style={{
                    fontSize: "11px",
                    color: "var(--text-tertiary)",
                    fontWeight: 500,
                  }}
                >
                  {s.label}
                </span>
              </div>
              <span
                style={{
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                }}
              >
                {s.value}
              </span>
            </div>
          ))}
        </div>

        {/* SRS Due Today card */}
        {dueToday > 0 && (
          <div
            className="card"
            style={{
              padding: "20px",
              border: "1px solid rgba(239,68,68,0.25)",
              background: "rgba(239,68,68,0.04)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "12px",
              }}
            >
              <h3
                style={{
                  fontSize: "14px",
                  fontWeight: 600,
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "var(--error)",
                }}
              >
                <AlertCircle size={14} /> Due for Review Today
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
                {dueToday} entries
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                marginBottom: "12px",
              }}
            >
              {dueTodayEntries.map((e) => {
                const nextDue = getNextReviewDate(e);
                const daysOverdue = nextDue
                  ? Math.floor((Date.now() - nextDue.getTime()) / 86400000)
                  : 0;
                return (
                  <div
                    key={e.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      background: "var(--bg-secondary)",
                    }}
                  >
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        background: getSubjectColor(e.subject),
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 600,
                          color: "var(--text-primary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {e.subject.trim()} — {e.topic.trim() || "General"}
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--text-tertiary)",
                        }}
                      >
                        {(e.review_count || 0) === 0
                          ? "Never reviewed"
                          : `Reviewed ${e.review_count}x`}
                        {daysOverdue > 0
                          ? ` · ${daysOverdue}d overdue`
                          : " · Due today"}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: "11px",
                        color: difficultyColor(e.difficulty),
                        flexShrink: 0,
                        fontWeight: 600,
                      }}
                    >
                      {difficultyLabel(e.difficulty)}
                    </span>
                  </div>
                );
              })}
              {dueToday > 6 && (
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--text-tertiary)",
                    textAlign: "center",
                    padding: "4px 0",
                  }}
                >
                  + {dueToday - 6} more entries due
                </div>
              )}
            </div>
            <button
              className="btn-primary"
              onClick={() => setSessionStarted(true)}
              style={{ padding: "8px 20px", fontSize: "14px" }}
            >
              <Play size={14} /> Start Review — {dueToday} Due
            </button>
          </div>
        )}

        {/* Filter */}
        <div
          className="card"
          style={{
            padding: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <h3 style={{ fontSize: "14px", fontWeight: 600, margin: 0 }}>
            Session Settings
          </h3>
          <div>
            <label
              style={{
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--text-secondary)",
                marginBottom: "6px",
                display: "block",
              }}
            >
              Filter by Subject
            </label>
            <select
              className="input-field"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="">All Subjects ({entries.length} entries)</option>
              {allSubjects.map((s) => {
                const count = entries.filter(
                  (e) => e.subject.trim() === s,
                ).length;
                return (
                  <option key={s} value={s}>
                    {s} ({count})
                  </option>
                );
              })}
            </select>
          </div>
          <div
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              className="btn-primary"
              onClick={() => setSessionStarted(true)}
              disabled={queue.length === 0}
              style={{ padding: "10px 24px", fontSize: "15px" }}
            >
              <Play size={16} /> Start Review Session
            </button>
            <span style={{ fontSize: "13px", color: "var(--text-tertiary)" }}>
              {queue.length} entries queued
            </span>
          </div>
        </div>

        {/* Priority entries preview */}
        {queue.slice(0, 5).length > 0 && (
          <div className="card" style={{ padding: "20px" }}>
            <h3
              style={{
                fontSize: "14px",
                fontWeight: 600,
                margin: "0 0 12px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <AlertCircle size={14} style={{ color: "var(--error)" }} />{" "}
              Priority Entries
            </h3>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              {queue.slice(0, 5).map((e) => (
                <div
                  key={e.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    background: "var(--bg-secondary)",
                  }}
                >
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      background: getSubjectColor(e.subject),
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                      }}
                    >
                      {e.subject.trim()} — {e.topic.trim() || "General"}
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: "var(--text-tertiary)",
                      }}
                    >
                      {(e.review_count || 0) === 0
                        ? "Never reviewed"
                        : `Reviewed ${e.review_count}x`}
                      {e.last_reviewed
                        ? ` · Last: ${formatDate(e.last_reviewed.split("T")[0])}`
                        : ""}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: "12px",
                      color: difficultyColor(e.difficulty),
                      flexShrink: 0,
                    }}
                  >
                    {difficultyLabel(e.difficulty)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Session complete
  if (queue.length === 0) {
    return (
      <div
        className="desktop-page-bottom-padding"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          alignItems: "center",
          padding: "40px 20px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "84px",
            height: "84px",
            borderRadius: "50%",
            background:
              "linear-gradient(135deg, rgba(16,185,129,0.2), rgba(14,165,233,0.15))",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
          }}
        >
          <CheckCircle2 size={40} style={{ color: "var(--success)" }} />
        </div>
        <div>
          <h2 style={{ fontSize: "22px", fontWeight: 700, margin: "0 0 8px" }}>
            Session Complete!
          </h2>
          <p
            style={{
              fontSize: "15px",
              color: "var(--text-secondary)",
              margin: 0,
            }}
          >
            You reviewed {reviewed} entries. Great work — your recall is getting
            stronger.
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={handleRestart}
          style={{ padding: "10px 24px" }}
        >
          <RotateCcw size={16} /> Start New Session
        </button>
      </div>
    );
  }

  // Active flashcard session
  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "16px" }}
    >
      {/* Progress bar */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <button
          className="btn-ghost"
          style={{ padding: "6px 8px" }}
          onClick={handleRestart}
        >
          <X size={16} />
        </button>
        <div style={{ flex: 1 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: "4px",
            }}
          >
            <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
              {reviewed} / {sessionPoolSize} reviewed
            </span>
            <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
              {queue.length} remaining
            </span>
          </div>
          <div className="progress-bar">
            <div
              className="progress-bar-fill"
              style={{
                width: `${completionPercent}%`,
                background:
                  completionPercent >= 100 ? "var(--success)" : "var(--accent)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Flashcard */}
      {current && (
        <div
          className="card"
          style={{
            padding: "0",
            overflow: "hidden",
            border: `2px solid ${color}30`,
          }}
        >
          {/* Card header */}
          <div
            style={{
              padding: "16px 20px",
              background: `linear-gradient(135deg, ${color}15 0%, transparent 70%)`,
              borderBottom: "1px solid var(--border-primary)",
              display: "flex",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <span
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "50%",
                background: color,
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: "13px", fontWeight: 600, color }}>
                {current.subject.trim()}
              </span>
              {current.topic && (
                <span
                  style={{
                    fontSize: "12px",
                    color: "var(--text-tertiary)",
                    marginLeft: "8px",
                  }}
                >
                  / {current.topic.trim()}
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <span
                style={{
                  fontSize: "11px",
                  color: difficultyColor(current.difficulty),
                  background: "var(--bg-secondary)",
                  padding: "2px 8px",
                  borderRadius: "6px",
                }}
              >
                {difficultyLabel(current.difficulty)}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  color: "var(--accent)",
                  background: "var(--accent-light)",
                  padding: "2px 8px",
                  borderRadius: "6px",
                }}
              >
                {current.review_count || 0}x reviewed
              </span>
            </div>
          </div>

          {/* Question area */}
          <div
            style={{
              padding: "28px 24px",
              minHeight: "160px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                fontSize: "11px",
                fontWeight: 600,
                color: "var(--text-tertiary)",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                marginBottom: "10px",
              }}
            >
              Topic
            </div>
            <h2
              style={{
                fontSize: "20px",
                fontWeight: 700,
                color: "var(--text-primary)",
                margin: "0 0 8px",
                lineHeight: 1.3,
              }}
            >
              {current.topic.trim() || current.subject.trim()}
            </h2>
            <div style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
              {formatFullDate(current.date)}
            </div>
          </div>

          {/* Answer area */}
          {showAnswer ? (
            <div
              style={{
                padding: "20px 24px",
                borderTop: "1px solid var(--border-primary)",
                background: "var(--bg-secondary)",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "var(--text-tertiary)",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  marginBottom: "10px",
                }}
              >
                Notes
              </div>
              {current.description ? (
                <p
                  style={{
                    fontSize: "14px",
                    color: "var(--text-primary)",
                    margin: 0,
                    lineHeight: 1.7,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {current.description}
                </p>
              ) : (
                <p
                  style={{
                    fontSize: "14px",
                    color: "var(--text-tertiary)",
                    margin: 0,
                    fontStyle: "italic",
                  }}
                >
                  No notes for this entry.
                </p>
              )}
              {current.tags?.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    gap: "6px",
                    flexWrap: "wrap",
                    marginTop: "12px",
                  }}
                >
                  {current.tags.map((tag, i) => (
                    <span key={i} className="badge badge-accent">
                      <Tag size={10} /> {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                padding: "16px 24px",
                borderTop: "1px solid var(--border-primary)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <button
                className="btn-secondary"
                style={{ gap: "8px" }}
                onClick={() => setShowAnswer(true)}
              >
                <Eye size={15} /> Show Answer
              </button>
            </div>
          )}

          {/* Action buttons — only visible after showing answer */}
          {showAnswer && (
            <div
              style={{
                padding: "16px 24px",
                borderTop: "1px solid var(--border-primary)",
                display: "flex",
                gap: "10px",
                justifyContent: "center",
                flexWrap: "wrap",
              }}
            >
              <button
                className="btn-ghost"
                style={{
                  color: "var(--error)",
                  flex: "1 1 120px",
                  justifyContent: "center",
                  border: "1px solid var(--error)",
                  borderRadius: "10px",
                  padding: "12px",
                }}
                onClick={handleSkip}
              >
                <ThumbsDown size={16} /> Needs More Study
              </button>
              <button
                className="btn-primary"
                style={{
                  flex: "1 1 120px",
                  justifyContent: "center",
                  background: "var(--success)",
                  padding: "12px",
                }}
                onClick={handleKnew}
              >
                <ThumbsUp size={16} /> Got It!
              </button>
            </div>
          )}
        </div>
      )}

      {/* Skip / navigate */}
      <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
        <button
          className="btn-ghost"
          style={{ fontSize: "13px" }}
          onClick={() => {
            setCurrentIdx((i) => Math.max(0, i - 1));
            setShowAnswer(false);
          }}
          disabled={currentIdx === 0}
        >
          <ChevronLeft size={14} /> Prev
        </button>
        <button
          className="btn-ghost"
          style={{ fontSize: "13px" }}
          onClick={() => {
            setCurrentIdx((i) => Math.min(queue.length - 1, i + 1));
            setShowAnswer(false);
          }}
          disabled={currentIdx >= queue.length - 1}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

// ─── Floating Session Timer ───
function FloatingSessionTimer({
  onStop,
}: {
  onStop: (seconds: number) => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const startRef = useRef<number | null>(null);
  const savedRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setSeconds(
        savedRef.current +
          Math.floor((Date.now() - (startRef.current || Date.now())) / 1000),
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  const handleStart = () => {
    startRef.current = Date.now();
    setRunning(true);
  };

  const handlePause = () => {
    savedRef.current = seconds;
    setRunning(false);
  };

  const handleStop = () => {
    savedRef.current = 0;
    setRunning(false);
    onStop(seconds);
    setSeconds(0);
  };

  const handleReset = () => {
    savedRef.current = 0;
    startRef.current = null;
    setRunning(false);
    setSeconds(0);
  };

  if (minimized) {
    return (
      <div
        style={{
          position: "fixed",
          bottom: "80px",
          right: "16px",
          zIndex: 90,
          background: running ? "var(--accent)" : "var(--bg-card)",
          border: `2px solid ${running ? "var(--accent)" : "var(--border-primary)"}`,
          borderRadius: "50px",
          padding: "8px 14px",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          boxShadow: "var(--shadow-lg)",
          cursor: "pointer",
        }}
        onClick={() => setMinimized(false)}
      >
        <Timer
          size={14}
          style={{ color: running ? "white" : "var(--accent)" }}
        />
        <span
          style={{
            fontSize: "13px",
            fontWeight: 700,
            color: running ? "white" : "var(--text-primary)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {formatTimerValue(seconds)}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        bottom: "80px",
        right: "16px",
        zIndex: 90,
        background: "var(--bg-card)",
        border: "1px solid var(--border-primary)",
        borderRadius: "16px",
        padding: "16px",
        width: "200px",
        boxShadow: "var(--shadow-lg)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Timer size={14} style={{ color: "var(--accent)" }} />
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--text-secondary)",
            }}
          >
            Study Timer
          </span>
        </div>
        <button
          className="btn-ghost"
          style={{ padding: "2px 4px" }}
          onClick={() => setMinimized(true)}
        >
          <Minus size={14} />
        </button>
      </div>

      <div
        style={{
          fontSize: "32px",
          fontWeight: 700,
          color: running ? "var(--accent)" : "var(--text-primary)",
          textAlign: "center",
          fontVariantNumeric: "tabular-nums",
          marginBottom: "12px",
          letterSpacing: "-1px",
        }}
      >
        {formatTimerValue(seconds)}
      </div>

      <div
        style={{
          display: "flex",
          gap: "6px",
          justifyContent: "center",
          marginBottom: "8px",
        }}
      >
        {!running ? (
          <button
            className="btn-primary"
            style={{ flex: 1, justifyContent: "center", padding: "8px" }}
            onClick={handleStart}
          >
            <Play size={14} /> {seconds > 0 ? "Resume" : "Start"}
          </button>
        ) : (
          <button
            className="btn-secondary"
            style={{ flex: 1, justifyContent: "center", padding: "8px" }}
            onClick={handlePause}
          >
            <Pause size={14} /> Pause
          </button>
        )}
        <button
          className="btn-ghost"
          style={{ padding: "8px 10px" }}
          onClick={handleReset}
          title="Reset"
        >
          <RotateCcw size={14} />
        </button>
      </div>

      {seconds > 0 && (
        <button
          className="btn-secondary"
          style={{
            width: "100%",
            justifyContent: "center",
            fontSize: "12px",
            padding: "7px",
          }}
          onClick={handleStop}
        >
          <Square size={12} /> Finish & Log Entry
        </button>
      )}
    </div>
  );
}

// ─── Command Palette ───
function CommandPalette({
  onClose,
  onNavigate,
  onAddEntry,
  onToggleTheme,
  entries,
}: {
  onClose: () => void;
  onNavigate: (tab: TabId) => void;
  onAddEntry: () => void;
  onToggleTheme: () => void;
  entries?: LearningEntry[];
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const navigationActions = [
    {
      label: "Go to Dashboard",
      icon: LayoutDashboard,
      action: () => {
        onNavigate("dashboard");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Daily Log",
      icon: BookOpen,
      action: () => {
        onNavigate("daily-log");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Subjects",
      icon: Layers,
      action: () => {
        onNavigate("subjects");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Goals",
      icon: Target,
      action: () => {
        onNavigate("goals");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Review",
      icon: RefreshCw,
      action: () => {
        onNavigate("review");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Schedule",
      icon: Clock,
      action: () => {
        onNavigate("schedule");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Mastery",
      icon: Trophy,
      action: () => {
        onNavigate("mastery");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Focus",
      icon: Zap,
      action: () => {
        onNavigate("focus");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Export",
      icon: Download,
      action: () => {
        onNavigate("export");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Go to Shortcuts",
      icon: Keyboard,
      action: () => {
        onNavigate("shortcuts");
        onClose();
      },
      type: "nav",
    },
    {
      label: "Add Study Entry",
      icon: Plus,
      action: () => {
        onAddEntry();
        onClose();
      },
      type: "action",
    },
    {
      label: "Toggle Theme",
      icon: Sun,
      action: () => {
        onToggleTheme();
        onClose();
      },
      type: "action",
    },
  ];

  const entryActions = (entries || []).map((e) => ({
    label: `${e.subject.trim()} - ${e.topic.trim() || "General"} (${e.date})`,
    icon: BookOpen,
    action: () => {
      onNavigate("daily-log");
      onClose();
    },
    type: "entry" as const,
    entry: e,
  }));

  const allActions = [...navigationActions, ...entryActions];

  const filtered = query
    ? allActions.filter((a) =>
        a.label.toLowerCase().includes(query.toLowerCase()),
      )
    : navigationActions;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{ alignItems: "flex-start", paddingTop: "15vh" }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: "0", maxWidth: "480px", overflowY: "auto" }}
      >
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid var(--border-primary)",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <Brain size={18} style={{ color: "var(--text-tertiary)" }} />
          <input
            ref={inputRef}
            className="input-field"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command..."
            maxLength={200}
            style={{ border: "none", padding: "4px 0", boxShadow: "none" }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && filtered[0]) filtered[0].action();
            }}
          />
          <kbd
            style={{
              fontSize: "11px",
              color: "var(--text-tertiary)",
              background: "var(--bg-tertiary)",
              padding: "2px 6px",
              borderRadius: "4px",
            }}
          >
            ESC
          </kbd>
        </div>
        <div style={{ padding: "8px", maxHeight: "300px", overflowY: "auto" }}>
          {filtered.map((a, i) => (
            <button
              key={i}
              onClick={a.action}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                color: "var(--text-primary)",
                fontSize: "14px",
                textAlign: "left",
                transition: "background 0.1s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "var(--bg-tertiary)")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <a.icon size={16} style={{ color: "var(--text-tertiary)" }} />
              {a.label}
            </button>
          ))}
          {filtered.length === 0 && (
            <div
              style={{
                padding: "20px",
                textAlign: "center",
                color: "var(--text-tertiary)",
                fontSize: "14px",
              }}
            >
              No commands found
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Dashboard Page ───
function DashboardPage({
  stats,
  onNavigate,
  onAddEntry,
}: {
  stats: any;
  onNavigate: (tab: TabId) => void;
  onAddEntry: () => void;
}) {
  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "16px" }}
    >
      <div>
        <h1
          style={{
            fontSize: "clamp(20px, 5vw, 28px)",
            fontWeight: 700,
            margin: "0 0 4px",
          }}
        >
          Dashboard
        </h1>
        <p
          style={{
            fontSize: "clamp(12px, 2vw, 14px)",
            color: "var(--text-secondary)",
            margin: 0,
          }}
        >
          Your learning overview and quick actions
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(80px, 1fr))",
          gap: "8px",
        }}
      >
        <button className="btn-primary" onClick={onAddEntry}>
          <Plus size={14} />
          AddEntry
        </button>
        <button
          className="btn-secondary"
          onClick={() => onNavigate("subjects")}
        >
          <Layers size={14} />
          Subject
        </button>
        <button className="btn-secondary" onClick={() => onNavigate("goals")}>
          <Target size={14} />
          Goals
        </button>
      </div>

      {/* Stats Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(85px, 1fr))",
          gap: "10px",
        }}
      >
        <div className="stat-card" style={{ padding: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <BookOpen
              size={14}
              style={{ color: "var(--accent)", flexShrink: 0 }}
            />
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                fontWeight: 500,
              }}
            >
              Entries
            </span>
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {stats.totalEntries}
          </span>
        </div>
        <div className="stat-card" style={{ padding: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <Layers
              size={14}
              style={{ color: "var(--success)", flexShrink: 0 }}
            />
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                fontWeight: 500,
              }}
            >
              Subjects
            </span>
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {stats.totalSubjects}
          </span>
        </div>
        <div className="stat-card" style={{ padding: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <Flame size={14} style={{ color: "#f97316", flexShrink: 0 }} />
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                fontWeight: 500,
              }}
            >
              Streak
            </span>
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {stats.streak}
          </span>
        </div>
        <div className="stat-card" style={{ padding: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <Clock
              size={14}
              style={{ color: "var(--warning)", flexShrink: 0 }}
            />
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                fontWeight: 500,
              }}
            >
              Weekly
            </span>
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {stats.weekEntries}
          </span>
        </div>
        <div className="stat-card" style={{ padding: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <Globe2 size={14} style={{ color: "#8b5cf6", flexShrink: 0 }} />
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                fontWeight: 500,
              }}
            >
              Topics
            </span>
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {stats.totalTopics}
          </span>
        </div>
        <div className="stat-card" style={{ padding: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <RefreshCw
              size={14}
              style={{ color: "var(--warning)", flexShrink: 0 }}
            />
            <span
              style={{
                fontSize: "11px",
                color: "var(--text-tertiary)",
                fontWeight: 500,
              }}
            >
              Review
            </span>
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {stats.needsReview}
          </span>
        </div>
      </div>

      {/* Two Column Layout - Stack on mobile */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
          gap: "12px",
        }}
      >
        <div className="card" style={{ padding: "20px" }}>
          <h3
            style={{
              fontSize: "14px",
              fontWeight: 600,
              margin: "0 0 12px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Activity size={16} style={{ color: "var(--accent)" }} /> Study
            Heatmap
          </h3>
          <div style={{ overflowX: "auto", paddingBottom: "8px" }}>
            <Heatmap data={stats.heatmapData} />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              marginTop: "8px",
              fontSize: "11px",
              color: "var(--text-tertiary)",
              flexWrap: "wrap",
            }}
          >
            <span>Less</span>
            <div
              style={{
                width: "12px",
                height: "12px",
                borderRadius: "2px",
                background: "var(--bg-tertiary)",
              }}
            />
            <div
              style={{
                width: "12px",
                height: "12px",
                borderRadius: "2px",
                background: "rgba(14, 165, 233, 0.3)",
              }}
            />
            <div
              style={{
                width: "12px",
                height: "12px",
                borderRadius: "2px",
                background: "rgba(14, 165, 233, 0.6)",
              }}
            />
            <div
              style={{
                width: "12px",
                height: "12px",
                borderRadius: "2px",
                background: "rgba(14, 165, 233, 1)",
              }}
            />
            <span>More</span>
          </div>
        </div>
        <div className="card" style={{ padding: "20px" }}>
          <h3
            style={{
              fontSize: "14px",
              fontWeight: 600,
              margin: "0 0 12px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <PieChart size={16} style={{ color: "var(--accent)" }} /> Subject
            Distribution
          </h3>
          <div style={{ overflowX: "auto", paddingBottom: "8px" }}>
            <SubjectBar distribution={stats.subjectDistribution} />
          </div>
        </div>
      </div>

      {/* Neglected Subjects Alert */}
      {stats.neglectedSubjects.length > 0 && (
        <div
          className="card"
          style={{
            padding: "16px",
            borderColor: "var(--warning)",
            background: "var(--warning-light)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "8px",
            }}
          >
            <AlertCircle size={18} style={{ color: "var(--warning)" }} />
            <h3
              style={{
                fontSize: "14px",
                fontWeight: 600,
                margin: 0,
                color: "var(--warning)",
              }}
            >
              Neglected Subjects
            </h3>
          </div>
          <p
            style={{
              fontSize: "13px",
              color: "var(--text-secondary)",
              margin: "0 0 8px",
            }}
          >
            These subjects haven't been studied in over 2 weeks:
          </p>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {stats.neglectedSubjects.map((s: string) => (
              <span key={s} className="badge badge-warning">
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Most Active Subject */}
      {stats.mostActiveSubject && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Award size={18} style={{ color: "var(--accent)" }} />
            <span style={{ fontSize: "14px", color: "var(--text-secondary)" }}>
              Most active subject:{" "}
            </span>
            <span
              style={{
                fontSize: "14px",
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              {stats.mostActiveSubject}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Daily Log Page ───
function DailyLogPage({
  entries,
  search,
  onDelete,
  onUpdate,
  loading,
  onIncrementReview,
  onDecrementReview,
}: {
  entries: LearningEntry[];
  search: string;
  onDelete: (id: string) => void;
  onUpdate: (id: string, e: Partial<LearningEntry>) => void;
  loading: boolean;
  onIncrementReview?: (id: string) => void;
  onDecrementReview?: (id: string) => void;
}) {
  const [subjectFilter, setSubjectFilter] = useState("");
  void setSubjectFilter;
  // changed: store id instead of whole objectf
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) || null,
    [entries, selectedEntryId],
  );

  const allSubjects = useMemo(
    () => [...new Set(entries.map((e) => e.subject.trim()))].sort(),
    [entries],
  );

  const filtered = useMemo(() => {
    let result = entries;
    if (search)
      result = result.filter(
        (e) =>
          e.subject.toLowerCase().includes(search.toLowerCase()) ||
          e.topic.toLowerCase().includes(search.toLowerCase()) ||
          e.description.toLowerCase().includes(search.toLowerCase()),
      );
    if (subjectFilter)
      result = result.filter((e) => e.subject.trim() === subjectFilter);
    return result;
  }, [entries, search, subjectFilter]);

  const grouped = useMemo(() => {
    const groups: Record<string, LearningEntry[]> = {};
    filtered.forEach((e) => {
      if (!groups[e.date]) groups[e.date] = [];
      groups[e.date].push(e);
    });
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "20px" }}
    >
      <div>
        <h1 style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 4px" }}>
          Daily Log
        </h1>
        <p
          style={{
            fontSize: "14px",
            color: "var(--text-secondary)",
            margin: 0,
          }}
        >
          {entries.length} entries recorded
        </p>
      </div>

      {loading ? (
        <div
          style={{
            textAlign: "center",
            padding: "40px",
            color: "var(--text-tertiary)",
          }}
        >
          Loading entries...
        </div>
      ) : grouped.length === 0 ? (
        <div className="card" style={{ padding: "40px", textAlign: "center" }}>
          <BookOpen
            size={40}
            style={{ color: "var(--text-tertiary)", marginBottom: "12px" }}
          />
          <p
            style={{
              fontSize: "16px",
              fontWeight: 500,
              color: "var(--text-secondary)",
              margin: "0 0 8px",
            }}
          >
            No entries found
          </p>
          <p
            style={{
              fontSize: "14px",
              color: "var(--text-tertiary)",
              margin: 0,
            }}
          >
            Start by adding your first study entry
          </p>
        </div>
      ) : (
        grouped.map(([date, dateEntries]) => (
          <div key={date}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "10px",
              }}
            >
              <CalendarDays size={14} style={{ color: "var(--accent)" }} />
              <h2
                style={{
                  fontSize: "14px",
                  fontWeight: 600,
                  margin: 0,
                  color: "var(--text-primary)",
                }}
              >
                {formatFullDate(date)}
              </h2>
              <span className="badge badge-accent">{dateEntries.length}</span>
            </div>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              {dateEntries.map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  onClick={() => setSelectedEntryId(entry.id)}
                  onDelete={onDelete}
                  searchQuery={search}
                />
              ))}
            </div>
          </div>
        ))
      )}

      {selectedEntry && (
        <EntryDetailModal
          entry={selectedEntry}
          onClose={() => setSelectedEntryId(null)}
          onDelete={onDelete}
          onUpdate={onUpdate}
          existingSubjects={allSubjects}
          entries={entries}
          onIncrementReview={onIncrementReview}
          onDecrementReview={onDecrementReview}
        />
      )}
    </div>
  );
}

// ─── Subjects Page ───
function SubjectsPage({
  entries,
  subjects,
  search,
  onAddSubject,
  onDeleteSubject,
  onUpdate,
  onDelete,
  onIncrementReview,
  onDecrementReview,
}: {
  entries: LearningEntry[];
  subjects: string[];
  search: string;
  onAddSubject: (name: string) => Promise<boolean>;
  onDeleteSubject: (name: string) => Promise<void>;
  onUpdate: (id: string, e: Partial<LearningEntry>) => void;
  onDelete: (id: string) => void;
  onIncrementReview?: (id: string) => void;
  onDecrementReview?: (id: string) => void;
}) {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<{
    name: string;
    entries: LearningEntry[];
  } | null>(null);
  const [newSubjectName, setNewSubjectName] = useState("");
  // changed: store id instead of whole object
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  const query = search.trim().toLowerCase();

  const matchesSearch = useCallback((entry: LearningEntry) => {
    const topic = entry.topic?.trim().toLowerCase() || "";
    const description = entry.description?.toLowerCase() || "";
    const subject = entry.subject.trim().toLowerCase();

    return (
      subject.includes(query) ||
      topic.includes(query) ||
      description.includes(query)
    );
  }, [query]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) || null,
    [entries, selectedEntryId],
  );
  const subjectInfoMap = useMemo(() => {
    const map: Record<string, SubjectInfo> = {};
    const subjectNames = [...new Set([
      ...subjects,
      ...entries.map((e) => e.subject.trim()),
    ].filter(Boolean))];
    subjectNames.forEach((name) => {
      const sEntries = entries.filter((e) => e.subject.trim() === name);
      const sTopics = [
        ...new Set(sEntries.map((e) => e.topic.trim()).filter(Boolean)),
      ];
      const lastStudied = sEntries.length
        ? sEntries.reduce(
            (latest, e) => (e.date > latest ? e.date : latest),
            "",
          )
        : null;
      const twoWeeksAgo = new Date();
      twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
      const twoWeeksStr = offsetDateStr(-14);
      map[name] = {
        name,
        entryCount: sEntries.length,
        topicCount: sTopics.length,
        topics: sTopics,
        lastStudied,
        isNeglected: !lastStudied || lastStudied < twoWeeksStr,
      };
    });
    return map;
  }, [entries, subjects]);

  const allSubjects = useMemo(() => {
    let result = Object.values(subjectInfoMap);

    if (query) {
      result = result.filter((subject) => {
        const matchesSubjectName = subject.name.toLowerCase().includes(query);
        const subjectEntries = entries.filter(
          (entry) => entry.subject.trim() === subject.name,
        );
        const matchesEntryText = subjectEntries.some((entry) =>
          matchesSearch(entry),
        );

        return matchesSubjectName || matchesEntryText;
      });
    }

    return result.sort((a, b) => b.entryCount - a.entryCount);
  }, [subjectInfoMap, entries, query, matchesSearch]);

  const subjectNames = useMemo(
    () => Object.keys(subjectInfoMap).sort(),
    [subjectInfoMap],
  );

  const selectedSubjectEntries = useMemo(() => {
    if (!selectedSubject) return [];

    const subjectEntries = entries.filter(
      (e) => e.subject.trim() === selectedSubject,
    );

    return query
      ? subjectEntries.filter((entry) => matchesSearch(entry))
      : subjectEntries;
  }, [entries, query, selectedSubject, matchesSearch]);

  const selectedTopicEntries = useMemo(() => {
    if (!selectedTopic) return [];

    const topicEntries = selectedSubjectEntries.filter(
      (entry) => entry.topic.trim() === selectedTopic.name,
    );

    return query
      ? topicEntries.filter((entry) => matchesSearch(entry))
      : topicEntries;
  }, [query, selectedSubjectEntries, selectedTopic, matchesSearch]);

  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "20px" }}
    >
      <div
        className="card"
        style={{
          padding: "14px",
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <h1
              style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 4px" }}
            >
              Subjects
            </h1>
            <p
              style={{
                fontSize: "14px",
                color: "var(--text-secondary)",
                margin: 0,
              }}
            >
              {allSubjects.length} subjects tracked
            </p>
          </div>
        </div>

        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const added = await onAddSubject(newSubjectName);
            if (added) setNewSubjectName("");
          }}
          style={{ display: "flex", gap: "8px", flex: "1 1 260px", maxWidth: "420px" }}
        >
          <input
            className="input-field"
            value={newSubjectName}
            onChange={(event) => setNewSubjectName(event.target.value)}
            placeholder="New subject name"
            aria-label="New subject name"
            maxLength={100}
          />
          <button className="btn-primary" type="submit" disabled={!newSubjectName.trim()}>
            <Plus size={16} /> Add subject
          </button>
        </form>

        <div
          style={{
            display: "flex",
            gap: "4px",
            background: "var(--bg-tertiary)",
            borderRadius: "8px",
            padding: "2px",
            marginLeft: "auto",
          }}
        >
          <button
            className={`btn-ghost ${viewMode === "grid" ? "chip-active" : ""}`}
            style={{ padding: "6px 10px", borderRadius: "6px" }}
            onClick={() => setViewMode("grid")}
          >
            <Layers size={14} />
          </button>
          <button
            className={`btn-ghost ${viewMode === "list" ? "chip-active" : ""}`}
            style={{ padding: "6px 10px", borderRadius: "6px" }}
            onClick={() => setViewMode("list")}
          >
            <ListChecks size={14} />
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            viewMode === "grid"
              ? "repeat(auto-fill, minmax(240px, 1fr))"
              : "1fr",
          gap: "10px",
        }}
      >
        {allSubjects.map((info) => (
          <SubjectCard
            key={info.name}
            info={info}
            onClick={() => setSelectedSubject(info.name)}
            onDelete={() => onDeleteSubject(info.name)}
          />
        ))}
      </div>

      {allSubjects.length === 0 && (
        <div className="card" style={{ padding: "40px", textAlign: "center" }}>
          <Layers
            size={40}
            style={{ color: "var(--text-tertiary)", marginBottom: "12px" }}
          />
          <p
            style={{
              fontSize: "16px",
              fontWeight: 500,
              color: "var(--text-secondary)",
              margin: "0 0 8px",
            }}
          >
            No subjects found
          </p>
        </div>
      )}

      {selectedSubject && !selectedTopic && (
        <SubjectTopicsModal
          subjectName={selectedSubject}
          entries={selectedSubjectEntries}
          onClose={() => {
            setSelectedSubject(null);
            setSelectedTopic(null);
          }}
          onTopicClick={(topicName, topicEntries) =>
            setSelectedTopic({ name: topicName, entries: topicEntries })
          }
        />
      )}

      {selectedSubject && selectedTopic && !selectedEntry && (
        <TopicEntriesModal
          topicName={selectedTopic.name}
          entries={selectedTopicEntries}
          subjectColor={getSubjectColor(selectedSubject)}
          subjectName={selectedSubject}
          searchQuery={search}
          onClose={() => {
            setSelectedSubject(null);
            setSelectedTopic(null);
          }}
          onBack={() => setSelectedTopic(null)}
          onEntryClick={(entry) => setSelectedEntryId(entry.id)}
        />
      )}

      {selectedEntry && (
        <EntryDetailModal
          entry={selectedEntry}
          onClose={() => setSelectedEntryId(null)}
          onDelete={(id) => {
            onDelete(id);
            setSelectedEntryId(null);
          }}
          onUpdate={onUpdate}
          existingSubjects={subjectNames}
          entries={entries}
          onIncrementReview={onIncrementReview}
          onDecrementReview={onDecrementReview}
        />
      )}
    </div>
  );
}

// ─── Goals Page ───
function GoalsPage({
  goals,
  onAdd,
  onUpdate,
  onDelete,
  existingSubjects,
  entries,
}: {
  goals: LearningGoal[];
  onAdd: (g: Partial<LearningGoal>) => void;
  onUpdate: (id: string, g: Partial<LearningGoal>) => void;
  onDelete: (id: string) => void;
  existingSubjects: string[];
  entries: LearningEntry[];
}) {
  const [statusFilter, setStatusFilter] = useState("active");
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [timerTick, setTimerTick] = useState(0);
  void [timerTick, setTimerTick];
  const [goalTimerSeconds, setGoalTimerSeconds] = useState<
    Record<string, number>
  >({});
  const [goalTimerRunning, setGoalTimerRunning] = useState<
    Record<string, boolean>
  >({});
  const goalTimerStartRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimerTick((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  const filtered = goals.filter((g) => {
    if (statusFilter === "all") return true;
    return g.status === statusFilter;
  });
  const activeCount = goals.filter((g) => g.status === "active").length;
  const completedCount = goals.filter((g) => g.status === "completed").length;
  const overdueCount = goals.filter((g) => {
    return (
      g.target_date &&
      new Date(g.target_date) < new Date() &&
      g.status !== "completed"
    );
  }).length;

  const getGoalTimerSeconds = (goalId: string) => {
    const savedSeconds = goalTimerSeconds[goalId] || 0;
    if (!goalTimerRunning[goalId]) return savedSeconds;

    const startedAt = goalTimerStartRef.current[goalId];
    if (!startedAt) return savedSeconds;

    return savedSeconds + Math.floor((Date.now() - startedAt) / 1000);
  };

  const handleStartGoalTimer = (goalId: string) => {
    if (goalTimerRunning[goalId]) return;
    goalTimerStartRef.current[goalId] = Date.now();
    setGoalTimerRunning((prev) => ({ ...prev, [goalId]: true }));
  };

  const handlePauseGoalTimer = (goalId: string) => {
    if (!goalTimerRunning[goalId]) return;

    setGoalTimerSeconds((prev) => ({
      ...prev,
      [goalId]: getGoalTimerSeconds(goalId),
    }));
    setGoalTimerRunning((prev) => ({ ...prev, [goalId]: false }));
  };

  const handleResetGoalTimer = (goalId: string) => {
    setGoalTimerSeconds((prev) => ({ ...prev, [goalId]: 0 }));
    setGoalTimerRunning((prev) => ({ ...prev, [goalId]: false }));
    delete goalTimerStartRef.current[goalId];
  };

  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "20px" }}
    >
      <div
        className="card"
        style={{
          padding: "18px 20px",
          background:
            "linear-gradient(135deg, rgba(16,185,129,0.08), rgba(14,165,233,0.06))",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <h1
              style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 4px" }}
            >
              Goals
            </h1>
            <p
              style={{
                fontSize: "14px",
                color: "var(--text-secondary)",
                margin: 0,
              }}
            >
              Track your study targets and keep momentum visible.
            </p>
          </div>
          <button className="btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> Add Goal
          </button>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
            gap: "10px",
            marginTop: "14px",
          }}
        >
          {[
            { label: "Active", value: activeCount, color: "var(--accent)" },
            {
              label: "Completed",
              value: completedCount,
              color: "var(--success)",
            },
            { label: "Overdue", value: overdueCount, color: "var(--error)" },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                padding: "10px 12px",
                borderRadius: "12px",
                background: "var(--bg-secondary)",
              }}
            >
              <div style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>
                {stat.label}
              </div>
              <div
                style={{ fontSize: "18px", fontWeight: 700, color: stat.color }}
              >
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
        {["active", "completed", "overdue", "all"].map((s) => (
          <button
            key={s}
            className={`chip ${statusFilter === s ? "chip-active" : ""}`}
            onClick={() => setStatusFilter(s)}
          >
            {s === "active" && <Zap size={12} />}
            {s === "completed" && <CheckCircle2 size={12} />}
            {s === "overdue" && <AlertCircle size={12} />}
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {filtered.map((g) => {
          const progress = g.target_entries
            ? Math.min((g.current_entries / g.target_entries) * 100, 100)
            : 0;
          const isOverdue =
            g.target_date &&
            new Date(g.target_date) < new Date() &&
            g.status !== "completed";
          return (
            <div key={g.id} className="card" style={{ padding: "20px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: "12px",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "4px",
                    }}
                  >
                    {g.status === "active" && (
                      <span className="badge badge-accent">Active</span>
                    )}
                    {g.status === "completed" && (
                      <span className="badge badge-success">Completed</span>
                    )}
                    {isOverdue && (
                      <span className="badge badge-error">Overdue</span>
                    )}
                  </div>
                  <h3
                    style={{
                      fontSize: "15px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      margin: 0,
                    }}
                  >
                    {g.goal_description}
                  </h3>
                  <span
                    style={{
                      fontSize: "12px",
                      color: getSubjectColor(g.subject),
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      marginTop: "2px",
                    }}
                  >
                    <BookOpen size={10} /> {g.subject}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  {g.status !== "completed" && (
                    <button
                      className="btn-ghost"
                      style={{ padding: "4px 6px" }}
                      onClick={() => onUpdate(g.id, { status: "completed" })}
                    >
                      <CheckCircle2
                        size={16}
                        style={{ color: "var(--success)" }}
                      />
                    </button>
                  )}
                  <button
                    className="btn-ghost"
                    style={{
                      padding: "4px 6px",
                      color:
                        confirmDeleteId === g.id ? "var(--error)" : undefined,
                    }}
                    onClick={() => {
                      if (confirmDeleteId === g.id) {
                        onDelete(g.id);
                        setConfirmDeleteId(null);
                        return;
                      }
                      setConfirmDeleteId(g.id);
                    }}
                    onMouseLeave={() => setConfirmDeleteId(null)}
                  >
                    {confirmDeleteId === g.id ? (
                      "Confirm"
                    ) : (
                      <Trash2 size={16} style={{ color: "var(--error)" }} />
                    )}
                  </button>
                </div>
              </div>
              {g.target_entries > 0 && (
                <div style={{ marginBottom: "8px" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {g.current_entries} / {g.target_entries} entries
                    </span>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "var(--accent)",
                      }}
                    >
                      {Math.round(progress)}%
                    </span>
                  </div>
                  <div className="progress-bar">
                    <div
                      className="progress-bar-fill"
                      style={{
                        width: `${progress}%`,
                        background:
                          progress >= 100 ? "var(--success)" : "var(--accent)",
                      }}
                    />
                  </div>
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  flexWrap: "wrap",
                  marginTop: "12px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "12px",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Clock size={12} />
                  <span>{formatTimerValue(getGoalTimerSeconds(g.id))}</span>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {goalTimerRunning[g.id] ? (
                    <button
                      className="btn-secondary"
                      style={{ padding: "6px 10px", fontSize: "12px" }}
                      onClick={() => handlePauseGoalTimer(g.id)}
                    >
                      Pause
                    </button>
                  ) : (
                    <button
                      className="btn-primary"
                      style={{ padding: "6px 10px", fontSize: "12px" }}
                      onClick={() => handleStartGoalTimer(g.id)}
                    >
                      Start
                    </button>
                  )}
                  <button
                    className="btn-ghost"
                    style={{ padding: "6px 10px", fontSize: "12px" }}
                    onClick={() => handleResetGoalTimer(g.id)}
                  >
                    Reset
                  </button>
                </div>
              </div>
              {g.target_date && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "12px",
                    color: isOverdue ? "var(--error)" : "var(--text-tertiary)",
                    marginTop: "10px",
                  }}
                >
                  <Calendar size={12} />{" "}
                  {new Date(g.target_date + "T00:00:00").toLocaleDateString(
                    "en-US",
                    { month: "short", day: "numeric", year: "numeric" },
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="card" style={{ padding: "40px", textAlign: "center" }}>
          <Target
            size={40}
            style={{ color: "var(--text-tertiary)", marginBottom: "12px" }}
          />
          <p
            style={{
              fontSize: "16px",
              fontWeight: 500,
              color: "var(--text-secondary)",
              margin: "0 0 8px",
            }}
          >
            No goals found
          </p>
          <p
            style={{
              fontSize: "14px",
              color: "var(--text-tertiary)",
              margin: "0 0 12px",
            }}
          >
            Create a goal to track your learning targets and stay consistent.
          </p>
          <button className="btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={14} /> Create First Goal
          </button>
        </div>
      )}

      {showAdd && (
        <AddGoalModal
          onClose={() => setShowAdd(false)}
          onSave={onAdd}
          existingSubjects={existingSubjects}
          entries={entries}
        />
      )}
    </div>
  );
}

// ─── Export Page ───
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (inQuotes && text[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (character === "," && !inQuotes) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && text[index + 1] === "\n") index++;
      row.push(field);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (inQuotes) throw new Error("CSV file contains an unclosed quoted field");
  row.push(field);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function ExportPage({ entries, onImport, showToast }: { entries: LearningEntry[]; onImport: () => void; showToast: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  const [format, setFormat] = useState<"csv" | "json" | "summary">("csv");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  type ImportEntry = Partial<LearningEntry> & { reviews?: number };

  const allSubjects = useMemo(
    () => [...new Set(entries.map((e) => e.subject.trim()))].sort(),
    [entries],
  );

  const filtered = useMemo(() => {
    let result = entries;
    if (subjectFilter)
      result = result.filter((e) => e.subject.trim() === subjectFilter);
    if (dateFrom) result = result.filter((e) => e.date >= dateFrom);
    if (dateTo) result = result.filter((e) => e.date <= dateTo);
    return result;
  }, [entries, subjectFilter, dateFrom, dateTo]);

  const exportData = () => {
    let content: string;
    let filename: string;
    let mimeType: string;

    if (format === "csv") {
      const headers = [
        "Date",
        "Subject",
        "Topic",
        "Description",
        "Difficulty",
        "Review Count",
        "Tags",
      ];
      const rows = filtered.map((e) => [
        e.date,
        e.subject.trim(),
        e.topic.trim(),
        (e.description || "").replace(/"/g, '""'),
        String(e.difficulty),
        String(e.review_count),
        (e.tags || []).join(";"),
      ]);
      content = [headers, ...rows]
        .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","))
        .join("\n");
      filename = "learning-entries.csv";
      mimeType = "text/csv";
    } else if (format === "json") {
      content = JSON.stringify(
        filtered.map((e) => ({
          date: e.date,
          subject: e.subject.trim(),
          topic: e.topic.trim(),
          description: e.description,
          difficulty: e.difficulty,
          reviews: e.review_count,
          tags: e.tags,
        })),
        null,
        2,
      );
      filename = "learning-entries.json";
      mimeType = "application/json";
    } else {
      const subjectCounts: Record<string, number> = {};
      filtered.forEach((e) => {
        subjectCounts[e.subject.trim()] =
          (subjectCounts[e.subject.trim()] || 0) + 1;
      });
      const topSubjects = Object.entries(subjectCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
      const uniqueDays = new Set(filtered.map((e) => e.date)).size;

      content = `LEARNING SUMMARY REPORT
========================
Generated: ${new Date().toLocaleDateString()}

OVERVIEW
--------
Total Entries: ${filtered.length}
Active Days: ${uniqueDays}
Subjects Covered: ${Object.keys(subjectCounts).length}
Average Difficulty: ${filtered.length ? (filtered.reduce((s, e) => s + (e.difficulty || 3), 0) / filtered.length).toFixed(1) : 0}/5

TOP SUBJECTS
------------
${topSubjects.map(([name, count], i) => `${i + 1}. ${name}: ${count} entries`).join("\n")}

REVIEW STATUS
-------------
Needs Review (0 reviews): ${filtered.filter((e) => (e.review_count || 0) === 0).length}
Reviewed at least once: ${filtered.filter((e) => (e.review_count || 0) > 0).length}
`;
      filename = "learning-summary.txt";
      mimeType = "text/plain";
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setImporting(true);
    let importedCount = 0;
    try {
      const importedData: ImportEntry[] = [];

      for (const file of files) {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith(".json")) {
          const parsed: unknown = JSON.parse(text);
          if (!Array.isArray(parsed)) {
            throw new Error(`${file.name} must contain a JSON array`);
          }
          importedData.push(...parsed.filter((item): item is ImportEntry =>
            Boolean(item) && typeof item === "object" && !Array.isArray(item),
          ));
        } else if (file.name.toLowerCase().endsWith(".csv")) {
          const [headerRow, ...dataRows] = parseCsvRows(text);
          if (!headerRow) continue;
          const headers = headerRow.map((header) =>
            header.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, ""),
          );
          for (const values of dataRows) {
            const entry: Partial<LearningEntry> = {};
            headers.forEach((header, index) => {
              const value = values[index] || "";
              if (header === "date") entry.date = value || localDateStr();
              if (header === "subject") entry.subject = value || "Imported";
              if (header === "topic") entry.topic = value || "Imported Entry";
              if (header === "description") entry.description = value;
              if (header === "difficulty") entry.difficulty = Number.parseInt(value, 10) || 3;
              if (header === "reviewcount" || header === "reviews") {
                entry.review_count = Number.parseInt(value, 10) || 0;
              }
              if (header === "tags") entry.tags = value ? value.split(";") : [];
            });
            if (entry.subject && entry.topic) importedData.push(entry);
          }
        }
      }

      if (importedData.length === 0) {
        showToast('No valid entries found in file', 'error');
        return;
      }

      const documents = importedData.map((entry) => ({
        date: entry.date || localDateStr(),
        subject: entry.subject || "Imported",
        topic: entry.topic || "Imported Entry",
        description: entry.description || "",
        difficulty: entry.difficulty || 3,
        review_count: entry.review_count ?? entry.reviews ?? 0,
        tags: entry.tags || [],
      }));

      for (let index = 0; index < documents.length; index += 100) {
        const batch = documents.slice(index, index + 100);
        await createMany<LearningEntry>("learning_entries", batch);
        importedCount += batch.length;
      }

      showToast(`Imported ${importedCount} entries from ${files.length} file${files.length === 1 ? "" : "s"}!`, 'success');
      onImport();
    } catch (err) {
      if (importedCount > 0) onImport();
      showToast(
        err instanceof Error
          ? importedCount
            ? `Import failed after ${importedCount} entries: ${err.message}`
            : `Import failed: ${err.message}`
          : 'Failed to parse file. Check format.',
        'error',
      );
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="desktop-page-bottom-padding"
      style={{ display: "flex", flexDirection: "column", gap: "20px" }}
    >
      <div>
        <h1 style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 4px" }}>
          Export & Import
        </h1>
        <p
          style={{
            fontSize: "14px",
            color: "var(--text-secondary)",
            margin: 0,
          }}
        >
          Export your learning data
        </p>
      </div>

      <div className="card" style={{ padding: "20px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 16px" }}>
          Export Settings
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label
              style={{
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--text-secondary)",
                marginBottom: "6px",
                display: "block",
              }}
            >
              Format
            </label>
            <div style={{ display: "flex", gap: "8px" }}>
              {(["csv", "json", "summary"] as const).map((f) => (
                <button
                  key={f}
                  className={`chip ${format === f ? "chip-active" : ""}`}
                  onClick={() => setFormat(f)}
                >
                  {f === "csv" && <FileSpreadsheet size={12} />}
                  {f === "json" && <FileJson size={12} />}
                  {f === "summary" && <FileText size={12} />}
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "12px",
            }}
          >
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                Subject
              </label>
              <select
                className="input-field"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
              >
                <option value="">All Subjects</option>
                {allSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                From
              </label>
              <input
                className="input-field"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                  display: "block",
                }}
              >
                To
              </label>
              <input
                className="input-field"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: "20px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "12px",
          }}
        >
          <h3 style={{ fontSize: "14px", fontWeight: 600, margin: 0 }}>
            Preview: {filtered.length} entries
          </h3>
          <button className="btn-primary" onClick={exportData}>
            <Download size={16} /> Export
          </button>
        </div>
        <div
          style={{
            maxHeight: "300px",
            overflow: "auto",
            borderRadius: "8px",
            border: "1px solid var(--border-primary)",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "13px",
            }}
          >
            <thead>
              <tr style={{ background: "var(--bg-tertiary)" }}>
                <th
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                  }}
                >
                  Date
                </th>
                <th
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                  }}
                >
                  Subject
                </th>
                <th
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                  }}
                >
                  Topic
                </th>
                <th
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                  }}
                >
                  Difficulty
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 20).map((e) => (
                <tr
                  key={e.id}
                  style={{ borderTop: "1px solid var(--border-secondary)" }}
                >
                  <td
                    style={{
                      padding: "8px 12px",
                      color: "var(--text-tertiary)",
                    }}
                  >
                    {e.date}
                  </td>
                  <td style={{ padding: "8px 12px" }}>
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <span
                        style={{
                          width: "6px",
                          height: "6px",
                          borderRadius: "50%",
                          background: getSubjectColor(e.subject),
                        }}
                      />
                      {e.subject.trim()}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "8px 12px",
                      color: "var(--text-primary)",
                      maxWidth: "200px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {e.topic.trim()}
                  </td>
                  <td
                    style={{
                      padding: "8px 12px",
                      color: difficultyColor(e.difficulty),
                    }}
                  >
                    {difficultyLabel(e.difficulty)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 20 && (
            <div
              style={{
                padding: "8px 12px",
                textAlign: "center",
                fontSize: "12px",
                color: "var(--text-tertiary)",
              }}
            >
              Showing 20 of {filtered.length} entries
            </div>
          )}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "10px",
        }}
      >
        <div className="stat-card">
          <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
            Filtered Entries
          </span>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {filtered.length}
          </div>
        </div>
        <div className="stat-card">
          <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
            Subjects Covered
          </span>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {new Set(filtered.map((e) => e.subject.trim())).size}
          </div>
        </div>
        <div className="stat-card">
          <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
            Needs Review
          </span>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--warning)",
            }}
          >
            {filtered.filter((e) => (e.review_count || 0) === 0).length}
          </div>
        </div>
        <div className="stat-card">
          <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
            Active Days
          </span>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {new Set(filtered.map((e) => e.date)).size}
          </div>
        </div>
      </div>

      {/* Import Section */}
      <div className="card" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Upload size={16} style={{ color: '#10b981' }} />
          Import Data
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 16px' }}>
          Restore one or more JSON or CSV files. Entries will be appended (not replaced).
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.csv"
          multiple
          style={{ display: 'none' }}
          onChange={handleImport}
        />
        <button
          className="btn-secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          {importing ? (
            <>
              <div style={{ width: '14px', height: '14px', border: '2px solid var(--text-tertiary)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
              Importing...
            </>
          ) : (
            <>
              <Upload size={16} />
              Choose File
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ─── Shortcuts Page ───
function ShortcutsPage({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const shortcuts = [
    { keys: ["Ctrl", "K"], description: "Open command palette" },
    { keys: ["Ctrl", "W"], description: "Add new entry" },
    { keys: ["Esc"], description: "Close modal / dialog" },
  ];

  const tips = [
    {
      icon: Zap,
      title: "Quick Add",
      description: "Use the + button or Ctrl+N to quickly log a study session",
    },
    {
      icon: RefreshCw,
      title: "Review Queue",
      description: 'Entries with 0 reviews appear in the "Needs Review" count',
    },
    {
      icon: Tag,
      title: "Tags",
      description: 'Use tags like "paper" or "pinned" to organize entries',
    },
    {
      icon: Activity,
      title: "Heatmap",
      description: "Check the heatmap to visualize your study consistency",
    },
    {
      icon: AlertCircle,
      title: "Neglected Subjects",
      description:
        "Dashboard alerts you when subjects haven't been studied recently",
    },
    {
      icon: GraduationCap,
      title: "PSC Exams",
      description: "Track your preparation against PSC exam syllabi",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div>
        <h1 style={{ fontSize: "24px", fontWeight: 700, margin: "0 0 4px" }}>
          Shortcuts & Help
        </h1>
        <p
          style={{
            fontSize: "14px",
            color: "var(--text-secondary)",
            margin: 0,
          }}
        >
          Keyboard shortcuts and productivity tips
        </p>
      </div>

      <div className="card" style={{ padding: "20px" }}>
        <h2
          style={{
            fontSize: "16px",
            fontWeight: 600,
            margin: "0 0 16px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Keyboard size={18} style={{ color: "var(--accent)" }} /> Keyboard
          Shortcuts
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {shortcuts.map((s, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "8px 0",
                borderBottom:
                  i < shortcuts.length - 1
                    ? "1px solid var(--border-secondary)"
                    : "none",
              }}
            >
              <span style={{ fontSize: "14px", color: "var(--text-primary)" }}>
                {s.description}
              </span>
              <div style={{ display: "flex", gap: "4px" }}>
                {s.keys.map((k, j) => (
                  <kbd
                    key={j}
                    style={{
                      background: "var(--bg-tertiary)",
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--text-secondary)",
                      border: "1px solid var(--border-primary)",
                    }}
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: "20px" }}>
        <h2
          style={{
            fontSize: "16px",
            fontWeight: 600,
            margin: "0 0 16px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Lightbulb size={18} style={{ color: "var(--warning)" }} />{" "}
          Productivity Tips
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
            gap: "10px",
          }}
        >
          {tips.map((t, i) => (
            <div
              key={i}
              style={{
                padding: "12px",
                borderRadius: "10px",
                background: "var(--bg-secondary)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  marginBottom: "6px",
                }}
              >
                <t.icon size={14} style={{ color: "var(--accent)" }} />
                <span
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                  }}
                >
                  {t.title}
                </span>
              </div>
              <p
                style={{
                  fontSize: "12px",
                  color: "var(--text-secondary)",
                  margin: 0,
                  lineHeight: 1.5,
                }}
              >
                {t.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: "20px" }}>
        <h2
          style={{
            fontSize: "16px",
            fontWeight: 600,
            margin: "0 0 16px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Brain size={18} style={{ color: "var(--accent)" }} /> Quick
          Navigation
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: "8px",
          }}
        >
          {NAV_ITEMS.map((n) => (
            <button
              key={n.id}
              className="btn-secondary"
              style={{
                justifyContent: "flex-start",
                fontSize: "13px",
                padding: "8px 10px",
              }}
              onClick={() => onNavigate(n.id)}
            >
              <n.icon size={14} /> {n.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Main App ───
function LearningApp({ user, onLogout }: { user: AuthUser; onLogout: () => Promise<void> }) {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [subjectsSearch, setSubjectsSearch] = useState("");
  const [dailyLogSearch, setDailyLogSearch] = useState("");
  const { dark, toggle: toggleTheme } = useTheme();
  const { toasts, show: showToast } = useToast();
  const [savedSubjects, setSavedSubjects] = useState<string[]>([]);
  const {
    entries,
    loading: entriesLoading,
    add: addEntry,
    update: updateEntry,
    remove: deleteEntry,
    incrementReviewCount,
    decrementReviewCount,
    refetch: refetchEntries,
  } = useEntries();
  const {
    goals,
    add: addGoal,
    update: updateGoal,
    remove: deleteGoal,
  } = useGoals();
  const { stats } = useStats(entries);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [showSessionTimer, setShowSessionTimer] = useState(false);
  const [sessionElapsed, setSessionElapsed] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    list<{ name: string }>("subjects", { sort: [{ field: "name", ascending: true }] })
      .then((subjects) => setSavedSubjects(subjects.map((subject) => subject.name)))
      .catch((error) => {
        console.error("Error fetching subjects:", error);
        showToast("Failed to load saved subjects", "error");
      });
  }, [showToast]);

  const allSubjects = useMemo(
    () => Array.from(new Map([
      ...savedSubjects,
      ...entries.map((entry) => entry.subject.trim()),
    ].filter(Boolean).map((name) => [name.toLowerCase(), name])).values())
      .sort((a, b) => a.localeCompare(b)),
    [entries, savedSubjects],
  );

  const handleAddSubject = useCallback(async (rawName: string) => {
    const name = rawName.trim();
    if (!name) {
      showToast("Enter a subject name", "error");
      return false;
    }
    if (allSubjects.some((subject) => subject.toLowerCase() === name.toLowerCase())) {
      showToast("That subject already exists", "error");
      return false;
    }
    try {
      const subject = await create<{ name: string }>("subjects", { name });
      setSavedSubjects((previous) => [...previous, subject.name].sort((a, b) => a.localeCompare(b)));
      showToast(`Subject "${subject.name}" added!`, "success");
      return true;
    } catch (error) {
      console.error("Error adding subject:", error);
      showToast(error instanceof Error ? error.message : "Failed to add subject", "error");
      return false;
    }
  }, [allSubjects, showToast]);

  const handleDeleteSubject = useCallback(async (name: string) => {
    const normalizedName = name.trim().toLowerCase();
    if (entries.some((entry) => entry.subject.trim().toLowerCase() === normalizedName)) {
      showToast("Cannot delete a subject that has learning entries", "error");
      return;
    }

    try {
      const [subject] = await list<{ id: string; name: string }>("subjects", {
        filters: { name: { equals: name } },
      });
      if (!subject) throw new Error("Saved subject not found");

      await removeDocument("subjects", subject.id);
      setSavedSubjects((previous) =>
        previous.filter((savedSubject) => savedSubject.toLowerCase() !== normalizedName),
      );
      showToast(`Subject "${subject.name}" deleted`, "success");
    } catch (error) {
      console.error("Error deleting subject:", error);
      showToast(error instanceof Error ? error.message : "Failed to delete subject", "error");
    }
  }, [entries, showToast]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setShowCommandPalette(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "n") {
        e.preventDefault();
        setShowAddEntry(true);
      }
      if (e.key === "Escape") {
        setShowCommandPalette(false);
        setShowAddEntry(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleAddEntry = async (e: Partial<LearningEntry>) => {
    const result = await addEntry(e);
    if (result) {
      showToast("Entry added!", "success");
      refetchEntries();
    }
  };

  const handleDeleteEntry = async (id: string) => {
    await deleteEntry(id);
    showToast("Entry deleted", "info");
  };

  const handleUpdateEntry = async (id: string, e: Partial<LearningEntry>) => {
    await updateEntry(id, e);
    showToast("Entry updated!", "success");
    refetchEntries();
  };

  const handleAddGoal = async (g: Partial<LearningGoal>) => {
    await addGoal(g);
    showToast("Goal added!", "success");
  };

  const handleUpdateGoal = async (id: string, g: Partial<LearningGoal>) => {
    await updateGoal(id, g);
    showToast("Goal updated", "success");
  };

  const handleDeleteGoal = async (id: string) => {
    await deleteGoal(id);
    showToast("Goal deleted", "info");
  };

  const handleSessionStop = (seconds: number) => {
    setSessionElapsed(seconds);
    setShowSessionTimer(false);
    setShowAddEntry(true);
  };

  const renderPage = () => {
    switch (activeTab) {
      case "dashboard":
        return (
          <DashboardPage
            stats={stats}
            onNavigate={setActiveTab}
            onAddEntry={() => setShowAddEntry(true)}
          />
        );
      case "daily-log":
        return (
          <DailyLogPage
            entries={entries}
            search={dailyLogSearch}
            onDelete={handleDeleteEntry}
            onUpdate={handleUpdateEntry}
            loading={entriesLoading}
            onIncrementReview={incrementReviewCount}
            onDecrementReview={decrementReviewCount}
          />
        );
      case "subjects":
        return (
          <SubjectsPage
            entries={entries}
            subjects={allSubjects}
            search={subjectsSearch}
            onAddSubject={handleAddSubject}
            onDeleteSubject={handleDeleteSubject}
            onUpdate={handleUpdateEntry}
            onDelete={handleDeleteEntry}
            onIncrementReview={incrementReviewCount}
            onDecrementReview={decrementReviewCount}
          />
        );
      case "goals":
        return (
          <GoalsPage
            goals={goals}
            onAdd={handleAddGoal}
            onUpdate={handleUpdateGoal}
            onDelete={handleDeleteGoal}
            existingSubjects={allSubjects}
            entries={entries}
          />
        );
      case "review":
        return (
          <ReviewPage
            entries={entries}
            onIncrementReview={incrementReviewCount}
          />
        );
      case "schedule":
        return <SchedulePage subjects={allSubjects} showToast={showToast} />;
      case "mastery":
        return <MasteryPage savedSubjects={allSubjects} />;
      case "focus":
        return <FocusPage savedSubjects={allSubjects} />;
      case "achievements":
        return <AchievementsPage entries={entries} goals={goals} showToast={showToast} />;
      case "insights":
        return <InsightsPage entries={entries} />;
      case "export":
        return <ExportPage entries={entries} onImport={refetchEntries} showToast={showToast} />;
      case "shortcuts":
        return <ShortcutsPage onNavigate={setActiveTab} />;
      default:
        return null;
    }
  };

  return (
    <div
      className="app-shell"
      style={{
        display: "flex",
        minHeight: "100vh",
        ["--sidebar-width" as any]: sidebarCollapsed ? "64px" : "220px",
      }}
    >
      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div
          className="mobile-sidebar-overlay"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        style={{
          background: "var(--bg-card)",
          borderRight: "1px solid var(--border-primary)",
          padding: "16px 8px",
          flexDirection: "column",
          transition: "width 0.2s, transform 0.25s",
          overflowY: "auto",
          flexShrink: 0,
        }}
        className={`app-sidebar${mobileSidebarOpen ? " sidebar-mobile-open" : ""}`}
      >
        <div
          style={{
            padding: "8px 14px",
            marginBottom: "8px",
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
              background: "var(--accent)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Brain size={18} style={{ color: "white" }} />
          </div>
          {!sidebarCollapsed && (
            <span
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "var(--text-primary)",
                whiteSpace: "nowrap",
                flex: 1,
              }}
            >
              LearnOS
            </span>
          )}
          {mobileSidebarOpen && (
            <button
              className="btn-ghost mobile-menu-btn"
              onClick={() => setMobileSidebarOpen(false)}
              style={{ padding: "4px", marginLeft: "auto" }}
              aria-label="Close menu"
            >
              <X size={18} style={{ color: "var(--text-secondary)" }} />
            </button>
          )}
        </div>

        <nav
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            flex: 1,
          }}
        >
          {NAV_ITEMS.map((item) => {
            const needsReviewBadge =
              item.id === "review"
                ? entries.filter(isEntryDueForReview).length
                : 0;
            return (
              <button
                key={item.id}
                className={`sidebar-item ${activeTab === item.id ? "sidebar-item-active" : ""}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileSidebarOpen(false);
                }}
                style={{
                  justifyContent: sidebarCollapsed ? "center" : "flex-start",
                  position: "relative",
                }}
              >
                <item.icon size={18} />
                {!sidebarCollapsed && <span>{item.label}</span>}
                {needsReviewBadge > 0 && !sidebarCollapsed && (
                  <span
                    style={{
                      marginLeft: "auto",
                      background: "var(--error)",
                      color: "white",
                      borderRadius: "10px",
                      fontSize: "10px",
                      fontWeight: 700,
                      padding: "1px 6px",
                      minWidth: "18px",
                      textAlign: "center",
                    }}
                  >
                    {needsReviewBadge > 99 ? "99+" : needsReviewBadge}
                  </span>
                )}
                {needsReviewBadge > 0 && sidebarCollapsed && (
                  <span
                    style={{
                      position: "absolute",
                      top: "4px",
                      right: "4px",
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      background: "var(--error)",
                    }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            borderTop: "1px solid var(--border-primary)",
            paddingTop: "8px",
            marginTop: "8px",
          }}
        >
          <button
            className="sidebar-item"
            onClick={toggleTheme}
            style={{
              justifyContent: sidebarCollapsed ? "center" : "flex-start",
            }}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            {!sidebarCollapsed && (
              <span>{dark ? "Light Mode" : "Dark Mode"}</span>
            )}
          </button>
          <button
            className="sidebar-item"
            onClick={() => setShowCommandPalette(true)}
            style={{
              justifyContent: sidebarCollapsed ? "center" : "flex-start",
            }}
          >
            <Brain size={18} />
            {!sidebarCollapsed && <span>Commands</span>}
          </button>
          <button
            className="sidebar-item"
            onClick={() => {
              void onLogout().catch((error: unknown) => {
                showToast(error instanceof Error ? error.message : "Could not sign out", "error");
              });
            }}
            title={user.email}
            style={{
              justifyContent: sidebarCollapsed ? "center" : "flex-start",
            }}
          >
            <LogOut size={18} />
            {!sidebarCollapsed && <span>Sign out</span>}
          </button>
          <button
            className="sidebar-item"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            style={{
              justifyContent: sidebarCollapsed ? "center" : "flex-start",
            }}
          >
            <ChevronRight
              size={18}
              style={{
                transform: sidebarCollapsed ? "rotate(0deg)" : "rotate(180deg)",
                transition: "transform 0.2s",
              }}
            />
            {!sidebarCollapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="mobile-zoom-shell app-main">
        <header
          className="mobile-header app-header"
          style={{
            background: "var(--bg-card)",
            borderBottom: "1px solid var(--border-primary)",
            padding: "clamp(8px, 2vw, 12px) clamp(12px, 3vw, 20px)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <button
            className="btn-ghost mobile-menu-btn"
            style={{
              padding: "7px",
              borderRadius: "10px",
              background: mobileSidebarOpen
                ? "var(--accent-light)"
                : "transparent",
              border: `1.5px solid ${mobileSidebarOpen ? "var(--accent)" : "transparent"}`,
              transition: "all 0.18s",
            }}
            onClick={() => setMobileSidebarOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            {mobileSidebarOpen ? (
              <X size={20} style={{ color: "var(--accent)" }} />
            ) : (
              <Menu size={20} style={{ color: "var(--text-secondary)" }} />
            )}
          </button>
          {[
            "dashboard",
            "goals",
            "export",
            "shortcuts",
            "schedule",
            "mastery",
            "focus",
            "review",
            "achievements",
            "insights",
          ].includes(activeTab) && (
            <span
              style={{
                margin: "0 auto",
                fontSize: "18px",
                fontWeight: 700,
                color: "var(--text-primary)",
                whiteSpace: "nowrap",
              }}
            >
              LearnOS
            </span>
          )}
          {(activeTab === "subjects" || activeTab === "daily-log") && (
            <div
              className="mobile-search-group"
              style={{ position: "relative", flex: "1 1 320px", minWidth: 0 }}
            >
              <Search
                size={16}
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-tertiary)",
                }}
              />
              <input
                className="input-field"
                value={
                  activeTab === "subjects" ? subjectsSearch : dailyLogSearch
                }
                onChange={(e) =>
                  activeTab === "subjects"
                    ? setSubjectsSearch(e.target.value)
                    : setDailyLogSearch(e.target.value)
                }
                placeholder={
                  activeTab === "subjects"
                    ? "Search subjects, topics, and entries..."
                    : "Search entries..."
                }
                maxLength={200}
                style={{
                  paddingLeft: "36px",
                  background: "var(--bg-secondary)",
                  fontSize: "clamp(13px, 3vw, 14px)",
                }}
              />
            </div>
          )}

          <div
            className="mobile-actions"
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <button
              className="btn-ghost"
              onClick={() => setShowSessionTimer((v) => !v)}
              style={{ padding: "8px", position: "relative" }}
              title="Study Timer"
            >
              <Timer
                size={18}
                style={{
                  color: showSessionTimer ? "var(--accent)" : undefined,
                }}
              />
            </button>
            <button
              className="btn-primary"
              onClick={() => setShowAddEntry(true)}
              style={{ padding: "6px 14px" }}
            >
              <Plus size={16} />{" "}
              <span className="hidden sm:inline">Add Entry</span>
            </button>
            <button
              className="btn-ghost"
              onClick={toggleTheme}
              style={{ padding: "8px" }}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        <div className="app-main-content">
          <div className="mobile-page-shell">{renderPage()}</div>
        </div>

        <nav
          style={{
            display: "flex",
            background: "var(--bg-card)",
            borderTop: "1px solid var(--border-primary)",
            padding: "4px 0",
          }}
          className="app-bottom-nav lg:hidden"
        >
          {MOBILE_NAV.map((item) => {
            const reviewBadge =
              item.id === "review"
                ? entries.filter(isEntryDueForReview).length
                : 0;
            return (
              <button
                key={item.id}
                className={`bottom-nav-item ${activeTab === item.id ? "bottom-nav-item-active" : ""}`}
                onClick={() => setActiveTab(item.id)}
                style={{ position: "relative" }}
              >
                <div style={{ position: "relative" }}>
                  <item.icon size={20} />
                  {reviewBadge > 0 && (
                    <span
                      style={{
                        position: "absolute",
                        top: "-4px",
                        right: "-6px",
                        background: "var(--error)",
                        color: "white",
                        borderRadius: "50%",
                        width: "14px",
                        height: "14px",
                        fontSize: "9px",
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {reviewBadge > 9 ? "9+" : reviewBadge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </main>

      {showSessionTimer && <FloatingSessionTimer onStop={handleSessionStop} />}

      {showCommandPalette && (
        <CommandPalette
          onClose={() => setShowCommandPalette(false)}
          onNavigate={setActiveTab}
          onAddEntry={() => setShowAddEntry(true)}
          onToggleTheme={toggleTheme}
          entries={entries}
        />
      )}

      {showAddEntry && (
        <AddEntryModal
          onClose={() => {
            setShowAddEntry(false);
            setSessionElapsed(0);
          }}
          onSave={handleAddEntry}
          existingSubjects={allSubjects}
          entries={entries}
          sessionSeconds={sessionElapsed}
        />
      )}

      <ToastContainer toasts={toasts} />

      <ChatAssistant />
    </div>
  );
}

function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authNotice, setAuthNotice] = useState("");

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof Error && error.message !== "Not authenticated") {
          setAuthNotice("Could not reach the server. Check your connection and try signing in again.");
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  const handleLogout = async () => {
    await logout();
    setUser(null);
  };

  if (checkingSession) {
    return <main className="auth-page"><p>Checking your session...</p></main>;
  }
  if (!user) {
    return (
      <AuthPage
        notice={authNotice}
        onAuthenticated={(authenticatedUser) => {
          setAuthNotice("");
          setUser(authenticatedUser);
        }}
      />
    );
  }
  return <LearningApp user={user} onLogout={handleLogout} />;
}

export default App;
