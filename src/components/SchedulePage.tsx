import { useState, useMemo, useEffect, useRef } from "react";
import { useSchedule } from "../hooks/useSchedule";
import { useStudySessions } from "../hooks/useStudySessions";
import type { StudySchedule } from "../types";
import {
  Plus,
  Clock,
  Trash2,
  Pencil,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  BookOpen,
  CheckCircle2,
  Timer,
  Repeat,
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

interface SchedulePageProps {
  subjects: string[];
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

export default function SchedulePage({ subjects, showToast }: SchedulePageProps) {
  const {
    schedules,
    loading: schedulesLoading,
    error: schedulesError,
    addSchedule,
    updateSchedule,
    deleteSchedule,
    refresh: refreshSchedules,
  } = useSchedule();
  const { sessions, loading: sessionsLoading, addSession } = useStudySessions();
  const remindedStarts = useRef(new Set<string>());

  const [selectedDay, setSelectedDay] = useState(new Date().getDay());
  const [weekOffset, setWeekOffset] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);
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

  const weekDates = useMemo(() => {
    const weekStart = new Date();
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return d;
    });
  }, [weekOffset]);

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
  const progress = totalPlanned > 0
    ? Math.min(100, Math.round((totalCompleted / totalPlanned) * 100))
    : 0;
  const weekLabel = `${weekDates[0].toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })} – ${weekDates[6].toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;

  useEffect(() => {
    if (schedulesLoading || sessionsLoading) return;

    const checkForStartingSessions = () => {
      const now = new Date();
      const today = localDateStr(now);
      const nowMs = now.getTime();

      for (const schedule of schedules) {
        if (schedule.day_of_week !== now.getDay()) continue;

        const [hours, minutes] = schedule.start_time.split(":").map(Number);
        if (!Number.isInteger(hours) || !Number.isInteger(minutes)) continue;

        const startsAt = new Date(now);
        startsAt.setHours(hours, minutes, 0, 0);
        const elapsed = nowMs - startsAt.getTime();
        if (elapsed < 0 || elapsed >= 5 * 60 * 1000) continue;

        const reminderKey = `${today}:${schedule.id}`;
        if (remindedStarts.current.has(reminderKey)) continue;
        remindedStarts.current.add(reminderKey);

        const alreadyCompleted = sessions.some(
          (session) =>
            session.schedule_id === schedule.id &&
            session.session_date === today &&
            session.completed,
        );
        if (alreadyCompleted) continue;

        showToast(`${schedule.subject} study session is starting now.`, "info");
      }
    };

    checkForStartingSessions();
    const intervalId = window.setInterval(checkForStartingSessions, 15_000);
    return () => window.clearInterval(intervalId);
  }, [schedules, schedulesLoading, sessions, sessionsLoading, showToast]);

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
    const duration = form.duration_minutes;
    if (!form.subject?.trim() || !form.start_time) {
      showToast("Add a subject and start time to continue", "error");
      return;
    }
    if (
      typeof duration !== "number" ||
      !Number.isInteger(duration) ||
      duration < 15 ||
      duration > 480
    ) {
      showToast("Choose a duration from 15 to 480 minutes", "error");
      return;
    }

    setSaving(true);
    try {
      const scheduleChanges = {
        day_of_week: Number(form.day_of_week ?? selectedDay),
        subject: form.subject.trim(),
        topic: form.topic?.trim() || "",
        start_time: form.start_time,
        duration_minutes: duration,
        color: form.color || COLORS[0],
        is_recurring: Boolean(form.is_recurring),
      };
      const saved = editingId
        ? await updateSchedule(editingId, scheduleChanges)
        : await addSchedule(scheduleChanges);
      if (!saved) {
        showToast("Couldn't save this session. Please try again.", "error");
        return;
      }
      showToast(editingId ? "Schedule updated" : "Schedule added", "success");
      setSelectedDay(Number(form.day_of_week ?? selectedDay));
      setShowAddModal(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (confirmDelete === id) {
      setWorkingId(id);
      try {
        const deleted = await deleteSchedule(id);
        if (!deleted) {
          showToast("Couldn't delete this session. Please try again.", "error");
          return;
        }
        setConfirmDelete(null);
        showToast("Schedule removed. Completed study history is preserved.", "success");
      } finally {
        setWorkingId(null);
      }
    } else {
      setConfirmDelete(id);
      setTimeout(() => setConfirmDelete(null), 3000);
      showToast("Completed study history will be kept when you delete a schedule.", "info");
    }
  }

  async function markDone(s: StudySchedule) {
    const dateStr = localDateStr(weekDates[selectedDay]);
    setWorkingId(s.id);
    try {
      const session = await addSession({
        schedule_id: s.id,
        session_date: dateStr,
        subject: s.subject,
        topic: s.topic,
        start_time: s.start_time,
        duration_minutes: s.duration_minutes,
        notes: "",
        completed: true,
      });
      if (!session) {
        showToast("Couldn't mark this session complete. Please try again.", "error");
        return;
      }
      showToast("Session marked complete", "success");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-5 desktop-page-bottom-padding">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-100 via-white to-violet-100 p-5 dark:border-slate-700 dark:from-sky-950/50 dark:via-slate-900 dark:to-violet-950/40 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-sky-400/10 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-sky-700 dark:bg-slate-800/80 dark:text-sky-300">
                <CalendarDays size={14} />
                YOUR STUDY PLAN
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
                Weekly Schedule
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Make time for what you want to learn.
              </p>
            </div>
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
            >
              <Plus size={18} /> Add session
            </button>
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {weekOffset === 0 ? "This week" : weekLabel}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {weekLabel}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setWeekOffset((offset) => offset - 1)}
                className="rounded-lg p-2 text-slate-600 transition hover:bg-white/70 hover:text-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Previous week"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => {
                  setWeekOffset(0);
                  setSelectedDay(new Date().getDay());
                }}
                disabled={weekOffset === 0}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-white/70 disabled:cursor-default disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Today
              </button>
              <button
                onClick={() => setWeekOffset((offset) => offset + 1)}
                className="rounded-lg p-2 text-slate-600 transition hover:bg-white/70 hover:text-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Next week"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {DAYS.map((day, i) => {
              const date = weekDates[i];
              const isToday = localDateStr(date) === localDateStr();
              const isSelected = i === selectedDay;
              const count = schedules.filter(
                (schedule) => schedule.day_of_week === i,
              ).length;
              return (
                <button
                  key={day}
                  onClick={() => setSelectedDay(i)}
                  aria-pressed={isSelected}
                  aria-label={`${day}, ${date.toLocaleDateString(undefined, {
                    month: "long",
                    day: "numeric",
                  })}${count ? `, ${count} sessions` : ", no sessions"}`}
                  className={`min-w-[66px] flex-1 rounded-2xl border px-2 py-2.5 text-center transition focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                    isSelected
                      ? "border-sky-500 bg-sky-500 text-white shadow-md shadow-sky-500/20"
                      : "border-white/70 bg-white/60 text-slate-600 hover:border-sky-200 hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/40 dark:text-slate-300 dark:hover:border-sky-800 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="block text-[11px] font-semibold uppercase tracking-wide">
                    {day.slice(0, 3)}
                  </span>
                  <span className="mt-1 block text-lg font-bold leading-none">
                    {date.getDate()}
                  </span>
                  <span
                    className={`mt-1 block text-[10px] ${
                      isSelected
                        ? "text-sky-100"
                        : isToday
                          ? "font-bold text-sky-600 dark:text-sky-300"
                          : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {count ? `${count} ${count === 1 ? "session" : "sessions"}` : isToday ? "Today" : " "}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Timer size={15} className="text-sky-500" /> Planned
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatDuration(totalPlanned)}
          </div>
        </div>
        <div className="card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <CheckCircle2 size={15} className="text-emerald-500" /> Completed
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatDuration(totalCompleted)}
          </div>
        </div>
        <div className="card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <BookOpen size={15} className="text-violet-500" /> Sessions
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {daySchedules.length}
          </div>
        </div>
        <div className="card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Daily progress</span>
            <span className="font-bold text-sky-600 dark:text-sky-400">{progress}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
            <div
              className="h-full rounded-full bg-sky-500 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </section>

      <section className="card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-700 sm:px-5">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Clock size={18} className="text-sky-500" />
              {DAYS[selectedDay]}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {weekDates[selectedDay].toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          </div>
          {daySchedules.length > 0 && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {daySchedules.length} {daySchedules.length === 1 ? "session" : "sessions"}
            </span>
          )}
        </div>

        {schedulesLoading ? (
          <div className="flex items-center justify-center gap-3 px-6 py-12 text-sm text-slate-500 dark:text-slate-400">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
            Loading your schedule...
          </div>
        ) : schedulesError ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="text-sm text-red-600 dark:text-red-300">{schedulesError}</p>
            <button
              onClick={() => void refreshSchedules()}
              className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Try again
            </button>
          </div>
        ) : daySchedules.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-500 dark:bg-sky-950/50 dark:text-sky-300">
              <CalendarDays size={26} />
            </div>
            <h4 className="mt-4 font-semibold text-slate-900 dark:text-slate-100">
              Nothing planned for {DAYS[selectedDay]}
            </h4>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              Keep it open for a break, or add a study session to your plan.
            </p>
            <button
              onClick={openAdd}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-600"
            >
              <Plus size={16} /> Plan a session
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {daySchedules.map((schedule) => {
              const isDone = daySessions.some(
                (session) =>
                  session.schedule_id === schedule.id && session.completed,
              );
              const isWorking = workingId === schedule.id;
              return (
                <article
                  key={schedule.id}
                  className="flex flex-col gap-3 p-4 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/30 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div
                      className="flex w-[76px] shrink-0 flex-col items-center justify-center rounded-xl border py-2"
                      style={{
                        borderColor: `${schedule.color}45`,
                        backgroundColor: `${schedule.color}12`,
                      }}
                    >
                      <span className="text-sm font-bold" style={{ color: schedule.color }}>
                        {schedule.start_time}
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDuration(schedule.duration_minutes)}
                      </span>
                    </div>
                    <div
                      className="h-10 w-1 shrink-0 rounded-full"
                      style={{ backgroundColor: schedule.color }}
                    />
                    <div className="min-w-0">
                      <h4 className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {schedule.subject}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {schedule.topic && <span className="truncate">{schedule.topic}</span>}
                        {schedule.is_recurring && (
                          <span className="inline-flex items-center gap-1">
                            <Repeat size={12} /> Weekly
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    {isDone ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <Check size={14} /> Completed
                      </span>
                    ) : (
                      <button
                        onClick={() => markDone(schedule)}
                        disabled={workingId !== null}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                      >
                        <Check size={14} /> Mark done
                      </button>
                    )}
                    <button
                      onClick={() => openEdit(schedule)}
                      aria-label={`Edit ${schedule.subject} session`}
                      className="rounded-lg p-2 text-slate-500 transition hover:bg-sky-50 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-sky-950/40 dark:hover:text-sky-300"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(schedule.id)}
                      disabled={isWorking}
                      aria-label={
                        confirmDelete === schedule.id
                          ? `Confirm delete ${schedule.subject} session`
                          : `Delete ${schedule.subject} session`
                      }
                      className={`rounded-lg p-2 transition disabled:opacity-50 ${
                        confirmDelete === schedule.id
                          ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300"
                          : "text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                      }`}
                    >
                      {confirmDelete === schedule.id ? (
                        <span className="inline-flex items-center gap-1">
                          <Check size={16} />
                          <span className="text-xs font-semibold">Confirm</span>
                        </span>
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                    {confirmDelete === schedule.id && (
                      <span className="sr-only">Click again to confirm deletion</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Add/Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-dialog-title"
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-800 sm:p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3
                  id="schedule-dialog-title"
                  className="text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  {editingId ? "Edit session" : "Plan a session"}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Add a study block to your weekly plan.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="schedule-day"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Day
                </label>
                <select
                  id="schedule-day"
                  value={form.day_of_week ?? selectedDay}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, day_of_week: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                >
                  {DAYS.map((day, index) => (
                    <option key={day} value={index}>{day}</option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="schedule-subject"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Subject
                </label>
                <input
                  id="schedule-subject"
                  value={form.subject || ""}
                  list="schedule-subjects"
                  onChange={(e) =>
                    setForm((f) => ({ ...f, subject: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                  placeholder="e.g. Mathematics"
                />
                <datalist id="schedule-subjects">
                  {subjects.map((subject) => (
                    <option key={subject} value={subject} />
                  ))}
                </datalist>
              </div>
              <div>
                <label
                  htmlFor="schedule-topic"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Topic <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="schedule-topic"
                  value={form.topic || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, topic: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                  placeholder="e.g. Calculus"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="schedule-time"
                    className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Start time
                  </label>
                  <input
                    id="schedule-time"
                    type="time"
                    value={form.start_time || "09:00"}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, start_time: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="schedule-duration"
                    className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Duration (minutes)
                  </label>
                  <input
                    id="schedule-duration"
                    type="number"
                    value={form.duration_minutes ?? 60}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        duration_minutes: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                    min={15}
                    max={480}
                    step={1}
                  />
                </div>
              </div>
              <div>
                <div className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Color
                </div>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, color }))}
                      aria-label={`Choose color ${color}`}
                      aria-pressed={form.color === color}
                      className={`h-8 w-8 rounded-full transition focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-800 ${
                        form.color === color
                          ? "scale-110 ring-2 ring-slate-500 ring-offset-2 dark:ring-slate-300"
                          : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <input
                  type="checkbox"
                  id="recurring"
                  checked={Boolean(form.is_recurring)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_recurring: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-sky-500 focus:ring-sky-500"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                    Repeat every week
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Keep this session in your weekly plan.
                  </span>
                </span>
              </label>
            </div>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setShowAddModal(false)}
                disabled={saving}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 rounded-xl bg-sky-500 px-4 py-2.5 font-medium text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-600 disabled:cursor-wait disabled:opacity-60"
              >
                {saving ? "Saving..." : editingId ? "Save changes" : "Add session"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
