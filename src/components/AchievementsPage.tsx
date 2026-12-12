import { useEffect, useState } from 'react';
import { list, update } from '../lib/api';
import { offsetDateStr } from '../lib/date';
import {
  Trophy, Footprints, BookOpen, GraduationCap, Award, Flame, Zap, Crown,
  Layers, Sparkles, Target, Crosshair, RefreshCw, Flag, Sword, CalendarCheck,
  Lock, X
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Achievement, LearningEntry, LearningGoal } from '../types';

const ICON_COMPONENTS: Record<string, LucideIcon> = {
  Trophy, Footprints, BookOpen, GraduationCap, Award, Flame, Zap, Crown,
  Layers, Sparkles, Target, Crosshair, RefreshCw, Flag, Sword, CalendarCheck,
};

function AchievementIcon({ name, size = 24, style }: { name: string; size?: number; style?: React.CSSProperties }) {
  const Icon = ICON_COMPONENTS[name] || Trophy;
  return <Icon size={size} style={style} />;
}

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  streak: { bg: 'rgba(251,146,60,0.12)', border: 'rgba(251,146,60,0.25)', text: '#fb923c' },
  volume: { bg: 'rgba(59,130,246,0.12)', border: 'rgba(59,130,246,0.25)', text: '#3b82f6' },
  mastery: { bg: 'rgba(168,85,247,0.12)', border: 'rgba(168,85,247,0.25)', text: '#a855f7' },
  consistency: { bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.25)', text: '#10b981' },
  milestone: { bg: 'rgba(236,72,153,0.12)', border: 'rgba(236,72,153,0.25)', text: '#ec4899' },
};

interface Props {
  entries: LearningEntry[];
  goals: LearningGoal[];
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export default function AchievementsPage({ entries, goals, showToast }: Props) {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [newUnlocks, setNewUnlocks] = useState<Achievement[]>([]);

  useEffect(() => {
    fetchAchievements();
  }, []);

  useEffect(() => {
    if (loading || achievements.length === 0) return;
    checkProgress();
  }, [entries, goals, achievements, loading]);

  async function fetchAchievements() {
    try {
      setAchievements(await list<Achievement>('achievements', {
        sort: [{ field: 'unlocked_at', ascending: false }, { field: 'threshold', ascending: true }],
      }));
    } catch (error) {
      console.error('Error fetching achievements:', error);
    } finally {
      setLoading(false);
    }
  }

  async function checkProgress() {
    const uniqueSubjects = new Set(entries.map(e => e.subject.trim()));
    const uniqueDates = new Set(entries.map(e => e.date.split('T')[0]));
    const maxDifficulty = Math.max(...entries.map(e => e.difficulty || 1), 0);
    const completedGoals = goals.filter(g => g.status === 'completed').length;

    // Calculate current streak
    const sortedDates = Array.from(uniqueDates).sort().reverse();
    let streak = 0;
    for (let i = 0; i < sortedDates.length; i++) {
      const expected = offsetDateStr(-i);
      if (sortedDates[i] === expected) {
        streak++;
      } else {
        break;
      }
    }

    const progressMap: Record<string, number> = {
      'first_entry': Math.min(entries.length, 1),
      'entries_10': Math.min(entries.length, 10),
      'entries_50': Math.min(entries.length, 50),
      'entries_100': Math.min(entries.length, 100),
      'streak_3': Math.min(streak, 3),
      'streak_7': Math.min(streak, 7),
      'streak_30': Math.min(streak, 30),
      'subjects_5': Math.min(uniqueSubjects.size, 5),
      'subjects_10': Math.min(uniqueSubjects.size, 10),
      'difficulty_5': maxDifficulty >= 5 ? 1 : 0,
      'goal_complete': Math.min(completedGoals, 1),
    };

    const newlyUnlocked: Achievement[] = [];

    try {
      for (const ach of achievements) {
        const progress = progressMap[ach.key] ?? 0;
        const isNowUnlocked = progress >= ach.threshold;
        const wasLocked = !ach.unlocked_at;

        if (isNowUnlocked && wasLocked) {
          await update<Achievement>('achievements', ach.id, { progress, unlocked_at: new Date().toISOString() });
          newlyUnlocked.push({ ...ach, progress, unlocked_at: new Date().toISOString() });
          showToast(`Achievement unlocked: ${ach.title}!`, 'success');
        } else if (progress !== ach.progress) {
          await update<Achievement>('achievements', ach.id, { progress });
        }
      }

      if (newlyUnlocked.length > 0) {
        setNewUnlocks(newlyUnlocked);
        await fetchAchievements();
      }
    } catch (error) {
      console.error('Error updating achievement progress:', error);
      showToast('Failed to update achievement progress', 'error');
    }
  }


  const unlockedCount = achievements.filter(a => a.unlocked_at).length;
  const totalCount = achievements.length;
  const categoryGroups = achievements.reduce((acc, ach) => {
    if (!acc[ach.category]) acc[ach.category] = [];
    acc[ach.category].push(ach);
    return acc;
  }, {} as Record<string, Achievement[]>);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '300px' }}>
        <div style={{ textAlign: 'center' }}>
          <Trophy size={32} style={{ color: 'var(--accent)', marginBottom: '12px' }} />
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading achievements...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* New Unlocks Toast */}
      {newUnlocks.length > 0 && (
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(168,85,247,0.15), rgba(236,72,153,0.15))',
            border: '1px solid rgba(168,85,247,0.3)',
            borderRadius: '12px',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: '15px', marginBottom: '4px', color: 'var(--text-primary)' }}>
              New Achievement{newUnlocks.length > 1 ? 's' : ''} Unlocked!
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              {newUnlocks.map(a => a.title).join(', ')}
            </div>
          </div>
          <button
            onClick={() => setNewUnlocks([])}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Header */}
      <div>
        <h1 style={{ fontSize: '24px', fontWeight: 700, margin: '0 0 4px' }}>Achievements</h1>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
          Track your learning milestones and unlock badges
        </p>
      </div>

      {/* Progress Summary */}
      <div
        className="card"
        style={{
          padding: '20px',
          background: 'linear-gradient(135deg, var(--bg-card), var(--bg-secondary))',
          border: '1px solid var(--border-primary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: unlockedCount > 0 ? 'linear-gradient(135deg, #a855f7, #ec4899)' : 'var(--bg-tertiary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: unlockedCount > 0 ? '0 4px 20px rgba(168,85,247,0.3)' : 'none',
            }}
          >
            <Trophy size={28} style={{ color: unlockedCount > 0 ? 'white' : 'var(--text-tertiary)' }} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {unlockedCount}/{totalCount}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Achievements Unlocked</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--accent)' }}>
              {totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0}%
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Complete</div>
          </div>
        </div>
        <div
          style={{
            height: '8px',
            background: 'var(--bg-tertiary)',
            borderRadius: '4px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${totalCount > 0 ? (unlockedCount / totalCount) * 100 : 0}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #a855f7, #ec4899)',
              borderRadius: '4px',
              transition: 'width 0.5s ease',
            }}
          />
        </div>
      </div>

      {/* Achievement Grid by Category */}
      {Object.entries(categoryGroups).map(([category, achs]) => {
        const colors = CATEGORY_COLORS[category] || CATEGORY_COLORS.milestone;
        return (
          <div key={category}>
            <h2
              style={{
                fontSize: '16px',
                fontWeight: 600,
                margin: '0 0 12px',
                textTransform: 'capitalize',
                color: colors.text,
              }}
            >
              {category}
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '12px',
              }}
            >
              {achs.map(ach => {
                const isUnlocked = !!ach.unlocked_at;
                const progress = ach.progress || 0;
                const progressPct = Math.min((progress / ach.threshold) * 100, 100);

                return (
                  <div
                    key={ach.id}
                    style={{
                      background: isUnlocked ? colors.bg : 'var(--bg-secondary)',
                      border: isUnlocked ? `1px solid ${colors.border}` : '1px solid var(--border-secondary)',
                      borderRadius: '12px',
                      padding: '16px',
                      opacity: isUnlocked ? 1 : 0.65,
                      transition: 'all 0.2s',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      <div
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '10px',
                          background: isUnlocked ? colors.bg : 'var(--bg-tertiary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {isUnlocked ? (
                          <AchievementIcon name={ach.icon_name} size={22} style={{ color: colors.text }} />
                        ) : (
                          <Lock size={20} style={{ color: 'var(--text-tertiary)' }} />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '2px', color: 'var(--text-primary)' }}>
                          {ach.title}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                          {ach.description}
                        </div>
                        {!isUnlocked && (
                          <div
                            style={{
                              height: '4px',
                              background: 'var(--bg-tertiary)',
                              borderRadius: '2px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${progressPct}%`,
                                height: '100%',
                                background: colors.text,
                                borderRadius: '2px',
                                transition: 'width 0.3s',
                              }}
                            />
                          </div>
                        )}
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
                          {isUnlocked ? (
                            <span style={{ color: colors.text }}>Unlocked</span>
                          ) : (
                            `${progress}/${ach.threshold}`
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
