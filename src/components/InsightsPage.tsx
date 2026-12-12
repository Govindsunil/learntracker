import { useMemo, useState } from 'react';
import {
  TrendingUp, TrendingDown, Minus, Calendar, Clock,
  Target, BarChart3, PieChart, Flame, Trophy,
  ChevronLeft, ChevronRight, BookOpen
} from 'lucide-react';
import type { LearningEntry } from '../types';
import { localDateStr, offsetDateStr } from '../lib/date';
import { getSubjectColor } from '../lib/utils';

interface Props {
  entries: LearningEntry[];
}

export default function InsightsPage({ entries }: Props) {
  const insights = useMemo(() => {
    const now = new Date();
    const thisWeekStart = new Date(now);
    thisWeekStart.setDate(now.getDate() - now.getDay());
    thisWeekStart.setHours(0, 0, 0, 0);

    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);

    const thisWeekEntries = entries.filter(e => new Date(e.date) >= thisWeekStart);
    const lastWeekEntries = entries.filter(e => {
      const d = new Date(e.date);
      return d >= lastWeekStart && d < thisWeekStart;
    });

    const thisWeekCount = thisWeekEntries.length;
    const lastWeekCount = lastWeekEntries.length;
    const weekOverWeekChange = lastWeekCount > 0
      ? Math.round(((thisWeekCount - lastWeekCount) / lastWeekCount) * 100)
      : thisWeekCount > 0 ? 100 : 0;

    // Last 4 weeks trend
    const weeksData: { week: string; count: number }[] = [];
    for (let i = 3; i >= 0; i--) {
      const start = new Date(thisWeekStart);
      start.setDate(start.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      const weekEntries = entries.filter(e => {
        const d = new Date(e.date);
        return d >= start && d < end;
      });
      weeksData.push({
        week: `Week ${4 - i}`,
        count: weekEntries.length,
      });
    }

    // Subject breakdown this week
    const subjectCounts = thisWeekEntries.reduce((acc, e) => {
      const subj = e.subject.trim();
      acc[subj] = (acc[subj] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const subjectBreakdown = Object.entries(subjectCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    // Best day of week
    const dayCounts = [0, 0, 0, 0, 0, 0, 0];
    entries.forEach(e => {
      const day = new Date(e.date).getDay();
      dayCounts[day]++;
    });
    const bestDayIndex = dayCounts.indexOf(Math.max(...dayCounts));
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const bestDay = dayNames[bestDayIndex];

    // Average entries per day this week
    const daysWithEntries = new Set(thisWeekEntries.map(e => e.date.split('T')[0])).size;
    const avgPerDay = daysWithEntries > 0 ? (thisWeekCount / daysWithEntries).toFixed(1) : '0';

    // Most productive day this week
    const thisWeekDayEntries: Record<string, number> = {};
    thisWeekEntries.forEach(e => {
      const day = e.date.split('T')[0];
      thisWeekDayEntries[day] = (thisWeekDayEntries[day] || 0) + 1;
    });
    const mostProductiveDay = Object.entries(thisWeekDayEntries)
      .sort((a, b) => b[1] - a[1])[0];

    // Current streak — allow today to be empty (streak continues from yesterday)
    const uniqueDates = [...new Set(entries.map(e => e.date.split('T')[0]))].sort().reverse();
    let streak = 0;
    const today = localDateStr();
    const yesterday = offsetDateStr(-1);
    const hasToday = uniqueDates.includes(today);
    if (hasToday || uniqueDates.includes(yesterday)) {
      for (let i = 0; i < uniqueDates.length; i++) {
        const expected = offsetDateStr(-i);
        if (uniqueDates[i] === expected) {
          streak++;
        } else {
          break;
        }
      }
    }

    // Difficulty distribution
    const difficultyDist = entries.reduce((acc, e) => {
      const d = e.difficulty || 1;
      acc[d] = (acc[d] || 0) + 1;
      return acc;
    }, {} as Record<number, number>);

    // Longest streak ever
    let longestStreak = 0;
    let currentStreak = 0;
    const allDates = [...new Set(entries.map(e => e.date.split('T')[0]))].sort();
    for (let i = 0; i < allDates.length; i++) {
      if (i === 0) {
        currentStreak = 1;
      } else {
        const prev = new Date(allDates[i - 1]);
        const curr = new Date(allDates[i]);
        const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          currentStreak++;
        } else {
          longestStreak = Math.max(longestStreak, currentStreak);
          currentStreak = 1;
        }
      }
    }
    longestStreak = Math.max(longestStreak, currentStreak);

    return {
      thisWeekCount,
      lastWeekCount,
      weekOverWeekChange,
      weeksData,
      subjectBreakdown,
      bestDay,
      avgPerDay,
      mostProductiveDay,
      streak,
      longestStreak,
      difficultyDist,
      totalEntries: entries.length,
      daysWithEntries,
    };
  }, [entries]);

  // ─── Interactive study calendar ───
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(localDateStr());

  const calData = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const startWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const countByDate: Record<string, number> = {};
    entries.forEach((e) => {
      const d = e.date.split('T')[0];
      countByDate[d] = (countByDate[d] || 0) + 1;
    });

    const cells: { date: string | null; count: number; day: number | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ date: null, count: 0, day: null });
    }
    let total = 0;
    let active = 0;
    let maxCount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const c = countByDate[ds] || 0;
      cells.push({ date: ds, count: c, day: d });
      total += c;
      if (c > 0) active++;
      if (c > maxCount) maxCount = c;
    }
    return { cells, total, active, maxCount, year, month, daysInMonth };
  }, [calMonth, entries]);

  const selectedDayEntries = useMemo(() => {
    if (!selectedDay) return [];
    return entries
      .filter((e) => e.date.split('T')[0] === selectedDay)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [entries, selectedDay]);

  const todayStr = localDateStr();
  const monthLabel = calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const isCurrentMonth =
    calMonth.getFullYear() === new Date().getFullYear() &&
    calMonth.getMonth() === new Date().getMonth();

  function shiftMonth(delta: number) {
    setCalMonth((prev) => {
      const d = new Date(prev);
      d.setMonth(d.getMonth() + delta);
      return d;
    });
  }

  function cellColor(count: number, max: number): string {
    if (count === 0) return 'var(--bg-tertiary)';
    const intensity = Math.min(count / Math.max(max, 1), 1);
    if (intensity >= 0.85) return 'var(--accent)';
    if (intensity >= 0.55) return 'rgba(14,165,233,0.7)';
    if (intensity >= 0.3) return 'rgba(14,165,233,0.45)';
    return 'rgba(14,165,233,0.22)';
  }

  const maxWeekCount = Math.max(...insights.weeksData.map(w => w.count), 1);
  const maxSubjectCount = insights.subjectBreakdown[0]?.[1] || 1;

  const trendIcon = insights.weekOverWeekChange > 0
    ? <TrendingUp size={16} style={{ color: '#10b981' }} />
    : insights.weekOverWeekChange < 0
      ? <TrendingDown size={16} style={{ color: '#ef4444' }} />
      : <Minus size={16} style={{ color: 'var(--text-tertiary)' }} />;

  const chartColors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div>
        <h1 style={{ fontSize: '24px', fontWeight: 700, margin: '0 0 4px' }}>Weekly Insights</h1>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
          Understand your learning patterns and trends
        </p>
      </div>

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
        }}
      >
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Calendar size={16} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>This Week</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {insights.thisWeekCount}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
            {trendIcon}
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {insights.weekOverWeekChange > 0 ? '+' : ''}{insights.weekOverWeekChange}% vs last week
            </span>
          </div>
        </div>

        <div className="card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Flame size={16} style={{ color: '#fb923c' }} />
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Current Streak</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {insights.streak} days
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            Best: {insights.longestStreak} days
          </div>
        </div>

        <div className="card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Target size={16} style={{ color: '#10b981' }} />
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Avg per Day</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {insights.avgPerDay}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            entries when active
          </div>
        </div>

        <div className="card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Trophy size={16} style={{ color: '#a855f7' }} />
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Most Productive</span>
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {insights.bestDay}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            Overall best day
          </div>
        </div>
      </div>

      {/* Interactive Study Calendar */}
      <div className="card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={16} style={{ color: 'var(--accent)' }} />
            Study Calendar
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => shiftMonth(-1)}
              style={{ background: 'var(--bg-tertiary)', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}
              title="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', minWidth: '130px', textAlign: 'center' }}>
              {monthLabel}
            </span>
            <button
              onClick={() => shiftMonth(1)}
              style={{ background: 'var(--bg-tertiary)', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}
              title="Next month"
            >
              <ChevronRight size={16} />
            </button>
            {!isCurrentMonth && (
              <button
                onClick={() => {
                  const d = new Date();
                  d.setDate(1);
                  d.setHours(0, 0, 0, 0);
                  setCalMonth(d);
                }}
                style={{ background: 'var(--accent-light)', color: 'var(--accent)', border: 'none', borderRadius: '8px', padding: '6px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', marginLeft: '4px' }}
              >
                Today
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1fr) minmax(240px, 1fr)', gap: '20px', alignItems: 'start' }}>
          {/* Calendar grid */}
          <div>
            {/* Weekday labels */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '6px' }}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <div key={i} style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-tertiary)', textAlign: 'center', padding: '4px 0' }}>
                  {d}
                </div>
              ))}
            </div>
            {/* Day cells */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
              {calData.cells.map((cell, i) => {
                if (cell.date === null) {
                  return <div key={i} style={{ aspectRatio: '1', minHeight: '34px' }} />;
                }
                const isToday = cell.date === todayStr;
                const isSelected = cell.date === selectedDay;
                const bg = cellColor(cell.count, calData.maxCount);
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedDay(cell.date)}
                    style={{
                      aspectRatio: '1',
                      minHeight: '34px',
                      borderRadius: '8px',
                      border: isSelected
                        ? '2px solid var(--accent)'
                        : isToday
                          ? '2px solid var(--text-tertiary)'
                          : '1px solid transparent',
                      background: bg,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '1px',
                      transition: 'transform 0.12s, box-shadow 0.12s',
                      padding: 0,
                      color: cell.count > 0 ? 'white' : 'var(--text-tertiary)',
                      fontWeight: cell.count > 0 ? 700 : 500,
                      fontSize: '12px',
                      position: 'relative',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.06)'; e.currentTarget.style.zIndex = '2'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.zIndex = '1'; }}
                    title={`${cell.date}: ${cell.count} entr${cell.count === 1 ? 'y' : 'ies'}`}
                  >
                    <span>{cell.day}</span>
                    {cell.count > 0 && (
                      <span style={{ fontSize: '9px', opacity: 0.9, lineHeight: 1 }}>
                        {cell.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend + month stats */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Less</span>
                {['var(--bg-tertiary)', 'rgba(14,165,233,0.22)', 'rgba(14,165,233,0.45)', 'rgba(14,165,233,0.7)', 'var(--accent)'].map((c, i) => (
                  <div key={i} style={{ width: '12px', height: '12px', borderRadius: '3px', background: c }} />
                ))}
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>More</span>
              </div>
              <div style={{ display: 'flex', gap: '14px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                <span><strong style={{ color: 'var(--text-primary)' }}>{calData.total}</strong> entries</span>
                <span><strong style={{ color: 'var(--text-primary)' }}>{calData.active}</strong>/{calData.daysInMonth} active days</span>
              </div>
            </div>
          </div>

          {/* Selected day details */}
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px', minHeight: '180px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={12} />
              {selectedDay
                ? new Date(selectedDay + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
                : 'Select a day'}
            </div>
            {selectedDayEntries.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 8px', color: 'var(--text-tertiary)', fontSize: '13px' }}>
                <BookOpen size={24} style={{ marginBottom: '8px', opacity: 0.5 }} />
                <p style={{ margin: 0 }}>No entries on this day</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
                {selectedDayEntries.map((e) => {
                  const color = getSubjectColor(e.subject);
                  return (
                    <div key={e.id} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '8px 10px', background: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-primary)' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: color, flexShrink: 0, marginTop: '6px' }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color }}>
                          {e.subject.trim()}
                          {e.topic && <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}> / {e.topic.trim()}</span>}
                        </div>
                        {e.description && (
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {e.description}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        {/* 4-Week Trend */}
        <div className="card" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 600, margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={16} style={{ color: 'var(--accent)' }} />
            4-Week Trend
          </h2>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', height: '120px' }}>
            {insights.weeksData.map((w, i) => (
              <div key={w.week} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div
                  style={{
                    width: '100%',
                    height: `${(w.count / maxWeekCount) * 100}%`,
                    minHeight: w.count > 0 ? '8px' : '2px',
                    background: i === 3 ? 'var(--accent)' : 'var(--bg-tertiary)',
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 0.3s',
                  }}
                />
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
                  {w.count}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                  {w.week}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Subject Breakdown */}
        <div className="card" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 600, margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <PieChart size={16} style={{ color: '#10b981' }} />
            Top Subjects This Week
          </h2>
          {insights.subjectBreakdown.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '13px', padding: '20px 0' }}>
              No entries this week yet
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {insights.subjectBreakdown.map(([subj, count], i) => (
                <div key={subj}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 500 }}>{subj}</span>
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{count}</span>
                  </div>
                  <div style={{ height: '6px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${(count / maxSubjectCount) * 100}%`,
                        height: '100%',
                        background: chartColors[i % chartColors.length],
                        borderRadius: '3px',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Difficulty Distribution */}
      <div className="card" style={{ padding: '20px' }}>
        <h2 style={{ fontSize: '15px', fontWeight: 600, margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={16} style={{ color: '#f59e0b' }} />
          Difficulty Distribution
        </h2>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'space-around' }}>
          {[1, 2, 3, 4, 5].map(level => {
            const count = insights.difficultyDist[level] || 0;
            const total = Object.values(insights.difficultyDist).reduce((a, b) => a + b, 0) || 1;
            const pct = Math.round((count / total) * 100);
            return (
              <div key={level} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>{count}</div>
                <div
                  style={{
                    fontSize: '11px',
                    color: 'white',
                    background: level <= 2 ? '#10b981' : level === 3 ? '#f59e0b' : '#ef4444',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    marginTop: '4px',
                  }}
                >
                  {pct}%
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                  Level {level}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '11px', color: 'var(--text-tertiary)' }}>
          Easy (1-2) = Green | Medium (3) = Yellow | Hard (4-5) = Red
        </div>
      </div>
    </div>
  );
}
