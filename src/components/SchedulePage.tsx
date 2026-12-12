import { useState, useMemo } from "react";
import { useSchedule } from "../hooks/useSchedule";
import { useStudySessions } from "../hooks/useStudySessions";
import { useToast } from "../hooks/useToast";
import { useTheme } from "../hooks/useTheme";
import type { StudySchedule } from "../types";
import {
  Plus,
  Clock,
  Trash2,
  CreditCard as Edit2,
  Check,
  X,
} from "lucide-react";
import { formatDuration } from "../lib/utils";
import { localDateStr } from "../lib/date";

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const COLORS = [
  "#0ea5e9",
  "#8b5cf6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#06b6d4",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export default function SchedulePage({ subjects }: { subjects: string[] }) {
  const { schedules, addSchedule, updateSchedule, deleteSchedule } =
    useSchedule();
  const { sessions, addSession } = useStudySessions();
  const { show } = useToast();
  const { dark } = useTheme();
  const isDark = dark;

  const [selectedDay, setSelectedDay] = useState(new Date().getDay());
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<StudySchedule>>({
    day_of_week: selectedDay,
    subject: "",
    topic: "",
    start_time: "09:00",
    duration_minutes: 60,
    color: COLORS[0],
    is_recurring: true,
  });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());

  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const daySchedules = useMemo(() => {
    return schedules
      .filter((s) => s.day_of_week === selectedDay)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [schedules, selectedDay]);

  const daySessions = useMemo(() => {
    const dateStr = localDateStr(weekDates[selectedDay]);
    return sessions.filter((s) => s.session_date === dateStr);
  }, [sessions, selectedDay, weekDates]);

  const totalPlanned = daySchedules.reduce(
    (sum, s) => sum + s.duration_minutes,
    0,
  );
  const totalCompleted = daySessions
    .filter((s) => s.completed)
    .reduce((sum, s) => sum + s.duration_minutes, 0);

  function openAdd() {
    setForm({
      day_of_week: selectedDay,
      subject: "",
      topic: "",
      start_time: "09:00",
      duration_minutes: 60,
      color: COLORS[0],
      is_recurring: true,
    });
    setEditingId(null);
    setShowAddModal(true);
  }

  function openEdit(s: StudySchedule) {
    setForm({ ...s });
    setEditingId(s.id);
    setShowAddModal(true);
  }

  async function handleSave() {
    if (!form.subject || !form.start_time) {
      show("Subject and start time are required", "error");
      return;
    }
    if (editingId) {
      await updateSchedule(editingId, form);
      show("Schedule updated", "success");
    } else {
      await addSchedule(
        form as Omit<StudySchedule, "id" | "created_at" | "updated_at">,
      );
      show("Schedule added", "success");
    }
    setShowAddModal(false);
  }

  async function handleDelete(id: string) {
    if (confirmDelete === id) {
      await deleteSchedule(id);
      setConfirmDelete(null);
      show("Schedule deleted", "success");
    } else {
      setConfirmDelete(id);
      setTimeout(() => setConfirmDelete(null), 3000);
    }
  }

  async function markDone(s: StudySchedule) {
    const dateStr = localDateStr(weekDates[selectedDay]);
    await addSession({
      schedule_id: s.id,
      session_date: dateStr,
      subject: s.subject,
      topic: s.topic,
      start_time: s.start_time,
      duration_minutes: s.duration_minutes,
      notes: "",
      completed: true,
    });
    show("Session marked complete", "success");
  }

  function getSlotTop(time: string) {
    const mins = timeToMinutes(time);
    return (mins / 60) * 64;
  }

  function getSlotHeight(duration: number) {
    return (duration / 60) * 64;
  }

  const headerGradient = isDark
    ? "bg-gradient-to-r from-sky-500/20 via-violet-500/20 to-sky-500/20"
    : "bg-gradient-to-r from-sky-100 via-violet-100 to-sky-100";

  return (
    <div className="space-y-6 desktop-page-bottom-padding">
      {/* Header */}
      <div
        className={`relative overflow-hidden rounded-2xl ${headerGradient} p-6 sm:p-8`}
      >
        <div className="relative z-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">
                Weekly Schedule
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Plan your study sessions and track completion
              </p>
            </div>
            <button
              onClick={openAdd}
              className="flex items-center gap-2 px-4 py-2.5 bg-sky-500 hover:bg-sky-600 text-white rounded-xl font-medium transition-all shadow-lg shadow-sky-500/25"
            >
              <Plus size={18} /> Add Session
            </button>
          </div>
          <div className="flex items-center gap-2 mt-4">
            {DAYS.map((day, i) => {
              const isToday = i === new Date().getDay();
              const isSelected = i === selectedDay;
              const date = weekDates[i];
              return (
                <button
                  key={day}
                  onClick={() => setSelectedDay(i)}
                  className={`flex-1 py-2 px-1 rounded-xl text-center transition-all ${
                    isSelected
                      ? "bg-sky-500 text-white shadow-lg shadow-sky-500/25"
                      : isToday
                        ? "bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <div className="text-xs font-medium uppercase tracking-wider">
                    {day.slice(0, 3)}
                  </div>
                  <div className="text-lg font-bold mt-0.5">
                    {date.getDate()}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Planned
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatDuration(totalPlanned)}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Completed
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatDuration(totalCompleted)}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Sessions
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {daySchedules.length}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Progress
          </div>
          <div className="text-2xl font-bold text-sky-600 dark:text-sky-400">
            {totalPlanned > 0
              ? Math.round((totalCompleted / totalPlanned) * 100)
              : 0}
            %
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Clock size={18} className="text-sky-500" /> {DAYS[selectedDay]}{" "}
            Timeline
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {weekDates[selectedDay].toDateString()}
          </span>
        </div>
        <div className="overflow-x-auto">
          <div className="relative min-h-[1536px] min-w-[600px]">
            {Array.from({ length: 24 }, (_, i) => {
              const slot = i.toString().padStart(2, "0") + ":00";
              return (
                <div
                  key={slot}
                  className="absolute left-0 right-0 flex items-center"
                  style={{ top: i * 64 }}
                >
                  <div className="w-16 text-xs text-slate-400 dark:text-slate-500 text-right pr-3 shrink-0">
                    {slot}
                  </div>
                  <div className="flex-1 border-t border-slate-200 dark:border-slate-700/50 h-0" />
                </div>
              );
            })}
            {daySchedules.map((s) => {
              const top = getSlotTop(s.start_time);
              const height = getSlotHeight(s.duration_minutes);
              const isDone = daySessions.some(
                (sess) => sess.schedule_id === s.id,
              );
              return (
                <div
                  key={s.id}
                  className="absolute left-20 right-4 rounded-xl p-3 transition-all hover:scale-[1.01] hover:shadow-lg cursor-pointer group"
                  style={{
                    top,
                    height: Math.max(height, 40),
                    backgroundColor: isDone ? `${s.color}30` : `${s.color}20`,
                    borderLeft: `4px solid ${s.color}`,
                  }}
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0">
                      <div
                        className="font-semibold text-sm truncate"
                        style={{ color: s.color }}
                      >
                        {s.subject}
                      </div>
                      {s.topic && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {s.topic}
                        </div>
                      )}
                      <div className="text-xs text-slate-400 dark:text-slate-500 mt-1 flex items-center gap-1">
                        <Clock size={10} /> {s.start_time} &middot;{" "}
                        {s.duration_minutes}m
                      </div>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {!isDone && (
                        <button
                          onClick={() => markDone(s)}
                          className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                        >
                          <Check size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => openEdit(s)}
                        className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20"
                      >
                        {confirmDelete === s.id ? (
                          <Check size={14} />
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingId ? "Edit Schedule" : "Add Schedule"}
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  value={form.subject || ""}
                  list="schedule-subjects"
                  onChange={(e) =>
                    setForm((f) => ({ ...f, subject: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-none"
                  placeholder="e.g. Mathematics"
                />
                <datalist id="schedule-subjects">
                  {subjects.map((subject) => (
                    <option key={subject} value={subject} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Topic (optional)
                </label>
                <input
                  value={form.topic || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, topic: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-none"
                  placeholder="e.g. Calculus"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={form.start_time || "09:00"}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, start_time: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    value={form.duration_minutes || 60}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        duration_minutes: parseInt(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-none"
                    min={15}
                    max={480}
                    step={15}
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setForm((f) => ({ ...f, color: c }))}
                      className={`w-8 h-8 rounded-full transition-all ${form.color === c ? "ring-2 ring-offset-2 ring-slate-400 dark:ring-slate-500 scale-110" : "hover:scale-105"}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="recurring"
                  checked={form.is_recurring}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_recurring: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-sky-500 focus:ring-sky-500"
                />
                <label
                  htmlFor="recurring"
                  className="text-sm text-slate-700 dark:text-slate-300"
                >
                  Recurring weekly
                </label>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowAddModal(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 font-medium transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="flex-1 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-medium transition-all shadow-lg shadow-sky-500/25"
              >
                {editingId ? "Update" : "Add"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
