import { useState, useMemo } from "react";
import { useMastery } from "../hooks/useMastery";
import { useStudySessions } from "../hooks/useStudySessions";
import { useEntries } from "../hooks/useData";
import { useToast } from "../hooks/useToast";
import { useTheme } from "../hooks/useTheme";
import type { SubjectMastery } from "../types";
import {
  Trophy,
  Clock,
  BookOpen,
  Flame,
  Star,
  Zap,
  Target,
  ChevronDown,
  ChevronUp,
  CreditCard as Edit2,
  Check,
  X,
} from "lucide-react";

const PROFICIENCY_LEVELS = [
  { min: 0, max: 20, label: "Novice", color: "#94a3b8", icon: BookOpen },
  { min: 21, max: 40, label: "Beginner", color: "#22c55e", icon: Zap },
  { min: 41, max: 60, label: "Intermediate", color: "#0ea5e9", icon: Target },
  { min: 61, max: 80, label: "Advanced", color: "#8b5cf6", icon: Star },
  { min: 81, max: 100, label: "Master", color: "#f59e0b", icon: Trophy },
];

function getLevel(proficiency: number) {
  return (
    PROFICIENCY_LEVELS.find(
      (l) => proficiency >= l.min && proficiency <= l.max,
    ) || PROFICIENCY_LEVELS[0]
  );
}

import { getSubjectColor } from "../lib/utils";

export default function MasteryPage({ savedSubjects }: { savedSubjects: string[] }) {
  const { mastery, upsertMastery } = useMastery();
  const { sessions } = useStudySessions();
  const { entries } = useEntries();
  const { show } = useToast();
  const { dark } = useTheme();
  const isDark = dark;

  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const [editingProficiency, setEditingProficiency] = useState<string | null>(
    null,
  );
  const [profValue, setProfValue] = useState(0);

  // Compute mastery from existing data if not yet tracked
  const computedMastery = useMemo(() => {
    const subjects = new Set<string>(savedSubjects);
    entries.forEach((e: { subject?: string }) => {
      if (e.subject) subjects.add(e.subject);
    });
    sessions.forEach((s: { subject?: string }) => {
      if (s.subject) subjects.add(s.subject);
    });

    const result: SubjectMastery[] = [];
    subjects.forEach((subject) => {
      const existing = mastery.find((m) => m.subject === subject);
      if (existing) {
        result.push(existing);
        return;
      }

      const subjectEntries = entries.filter(
        (e: { subject: string }) => e.subject === subject,
      );
      const subjectSessions = sessions.filter(
        (s: { subject: string }) => s.subject === subject,
      );
      const totalTime =
        subjectEntries.reduce(
          (sum: number, e: any) => sum + ((e as any).duration_minutes || 0),
          0,
        ) +
        subjectSessions.reduce(
          (sum: number, s: any) => sum + (s.duration_minutes || 0),
          0,
        );
      const totalSessions = subjectEntries.length + subjectSessions.length;
      const avgDiff =
        subjectEntries.length > 0
          ? Math.round(
              subjectEntries.reduce(
                (sum: number, e: { difficulty: number }) => sum + e.difficulty,
                0,
              ) / subjectEntries.length,
            )
          : 3;

      // Calculate proficiency based on time and consistency
      const proficiency = Math.min(
        100,
        Math.round(
          (totalTime / 600) * 20 +
            (totalSessions / 10) * 10 +
            (avgDiff >= 4 ? 10 : 0) +
            5,
        ),
      );

      const lastDate =
        subjectEntries.length > 0
          ? subjectEntries.sort(
              (a: { date: string }, b: { date: string }) =>
                new Date(b.date).getTime() - new Date(a.date).getTime(),
            )[0].date
          : subjectSessions.length > 0
            ? subjectSessions.sort(
                (a: { session_date: string }, b: { session_date: string }) =>
                  new Date(b.session_date).getTime() -
                  new Date(a.session_date).getTime(),
              )[0].session_date
            : null;

      result.push({
        id: "",
        subject,
        proficiency,
        total_study_time: totalTime,
        total_sessions: totalSessions,
        avg_difficulty: avgDiff,
        last_studied: lastDate,
        streak_days: 0,
        created_at: "",
        updated_at: "",
      });
    });

    return result.sort((a, b) => b.proficiency - a.proficiency);
  }, [mastery, entries, sessions, savedSubjects]);

  const overallStats = useMemo(() => {
    const totalTime = computedMastery.reduce(
      (sum, m) => sum + m.total_study_time,
      0,
    );
    const totalSessions = computedMastery.reduce(
      (sum, m) => sum + m.total_sessions,
      0,
    );
    const avgProf =
      computedMastery.length > 0
        ? Math.round(
            computedMastery.reduce((sum, m) => sum + m.proficiency, 0) /
              computedMastery.length,
          )
        : 0;
    const mastered = computedMastery.filter((m) => m.proficiency >= 80).length;
    return {
      totalTime,
      totalSessions,
      avgProf,
      mastered,
      totalSubjects: computedMastery.length,
    };
  }, [computedMastery]);

  async function saveProficiency(subject: string) {
    await upsertMastery(subject, { proficiency: profValue });
    setEditingProficiency(null);
    show("Proficiency updated", "success");
  }

  const headerGradient = isDark
    ? "bg-gradient-to-r from-violet-500/20 via-sky-500/20 to-violet-500/20"
    : "bg-gradient-to-r from-violet-100 via-sky-100 to-violet-100";

  return (
    <div className="space-y-6 desktop-page-bottom-padding">
      {/* Header */}
      <div
        className={`relative overflow-hidden rounded-2xl ${headerGradient} p-6 sm:p-8`}
      >
        <div className="relative z-10">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">
            Subject Mastery
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track your learning progress across all subjects
          </p>
        </div>
      </div>

      {/* Overall Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Avg Proficiency
          </div>
          <div className="text-2xl font-bold text-violet-600 dark:text-violet-400">
            {overallStats.avgProf}%
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Subjects
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {overallStats.totalSubjects}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Total Time
          </div>
          <div className="text-2xl font-bold text-sky-600 dark:text-sky-400">
            {Math.round((overallStats.totalTime / 60) * 10) / 10}h
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Mastered
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
            {overallStats.mastered}
          </div>
        </div>
      </div>

      {/* Subject Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {computedMastery.map((m) => {
          const level = getLevel(m.proficiency);
          const LevelIcon = level.icon;
          const color = getSubjectColor(m.subject);
          const isExpanded = expandedSubject === m.subject;
          const isEditing = editingProficiency === m.subject;

          return (
            <div
              key={m.subject}
              className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden transition-all hover:shadow-lg"
            >
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: `${color}20` }}
                    >
                      <BookOpen size={20} style={{ color }} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100">
                        {m.subject}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs">
                        <LevelIcon size={12} style={{ color: level.color }} />
                        <span
                          style={{ color: level.color }}
                          className="font-medium"
                        >
                          {level.label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={profValue}
                          onChange={(e) =>
                            setProfValue(
                              Math.min(
                                100,
                                Math.max(0, parseInt(e.target.value) || 0),
                              ),
                            )
                          }
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-slate-100 text-center"
                          min={0}
                          max={100}
                        />
                        <button
                          onClick={() => saveProficiency(m.subject)}
                          className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          onClick={() => setEditingProficiency(null)}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingProficiency(m.subject);
                          setProfValue(m.proficiency);
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}
                    <button
                      onClick={() =>
                        setExpandedSubject(isExpanded ? null : m.subject)
                      }
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400"
                    >
                      {isExpanded ? (
                        <ChevronUp size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="relative h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="absolute top-0 left-0 h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${m.proficiency}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
                <div className="flex justify-between mt-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {m.proficiency}%
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    100%
                  </span>
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2">
                      <Clock size={14} className="text-slate-400" />
                      <span className="text-sm text-slate-600 dark:text-slate-400">
                        {Math.round((m.total_study_time / 60) * 10) / 10}h
                        studied
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <BookOpen size={14} className="text-slate-400" />
                      <span className="text-sm text-slate-600 dark:text-slate-400">
                        {m.total_sessions} sessions
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Target size={14} className="text-slate-400" />
                      <span className="text-sm text-slate-600 dark:text-slate-400">
                        Avg difficulty: {m.avg_difficulty}/5
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Flame size={14} className="text-slate-400" />
                      <span className="text-sm text-slate-600 dark:text-slate-400">
                        {m.last_studied
                          ? `Last: ${new Date(m.last_studied).toLocaleDateString()}`
                          : "Not studied yet"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {computedMastery.length === 0 && (
        <div className="text-center py-16">
          <Trophy
            size={48}
            className="mx-auto text-slate-300 dark:text-slate-600 mb-4"
          />
          <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300 mb-2">
            No subjects yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Start logging entries to see your mastery progress.
          </p>
        </div>
      )}
    </div>
  );
}
