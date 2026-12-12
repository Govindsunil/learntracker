import { useState, useEffect, useCallback } from 'react';
import { create, list, remove as removeDocument, update as updateDocument } from '../lib/api';
import { offsetDateStr } from '../lib/date';
import type { LearningEntry, LearningGoal } from '../types';

// Derived subject info computed from learning_entries
export interface SubjectInfo {
  name: string;
  entryCount: number;
  topicCount: number;
  topics: string[];
  lastStudied: string | null;
  isNeglected: boolean;
}

export function useEntries(filters?: { subject?: string; topic?: string; needsReview?: boolean; dateFrom?: string; dateTo?: string; search?: string }) {
  const [entries, setEntries] = useState<LearningEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const filtersByField = {
        ...(filters?.subject ? { subject: { equals: filters.subject } } : {}),
        ...(filters?.topic ? { topic: { contains: filters.topic } } : {}),
        ...(filters?.dateFrom ? { date: { gte: filters.dateFrom } } : {}),
        ...(filters?.dateTo ? { date: { lte: filters.dateTo } } : {}),
      };
      const data = await list<LearningEntry>('learning_entries', {
        filters: filtersByField,
        search: filters?.search?.replace(/[,()]/g, '').slice(0, 100).trim(),
        sort: [{ field: 'date', ascending: false }, { field: 'created_at', ascending: false }],
        limit: 500,
      });
      setEntries(data);
    } catch (error) {
      console.error('Error fetching entries:', error);
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(filters)]);

  useEffect(() => { fetch(); }, [fetch]);

  const add = useCallback(async (e: Partial<LearningEntry>) => {
    try {
      const data = await create<LearningEntry>('learning_entries', e);
      setEntries(prev => [data, ...prev]);
      return data;
    } catch (error) {
      console.error('Error adding entry:', error);
      return null;
    }
  }, []);

  const update = useCallback(async (id: string, e: Partial<LearningEntry>) => {
    try {
      await updateDocument<LearningEntry>('learning_entries', id, e);
      await fetch();
    } catch (error) {
      console.error('Error updating entry:', error);
    }
  }, [fetch]);

  const remove = useCallback(async (id: string) => {
    try {
      await removeDocument('learning_entries', id);
      setEntries(prev => prev.filter(e => e.id !== id));
    } catch (error) {
      console.error('Error deleting entry:', error);
    }
  }, []);

  const incrementReviewCount = useCallback(async (id: string) => {
    const entry = entries.find(e => e.id === id);
    if (!entry) return;
    const newCount = (entry.review_count || 0) + 1;
    const now = new Date().toISOString();
    try {
      await updateDocument<LearningEntry>('learning_entries', id, { review_count: newCount, last_reviewed: now });
      setEntries(prev =>
        prev.map(e => e.id === id ? { ...e, review_count: newCount, last_reviewed: now } : e)
      );
    } catch (error) {
      console.error('Error updating review count:', error);
    }
  }, [entries]);

  const decrementReviewCount = useCallback(async (id: string) => {
    const entry = entries.find(e => e.id === id);
    if (!entry || (entry.review_count || 0) === 0) return;
    const newCount = Math.max(0, (entry.review_count || 0) - 1);
    try {
      await updateDocument<LearningEntry>('learning_entries', id, { review_count: newCount });
      setEntries(prev => prev.map(e => e.id === id ? { ...e, review_count: newCount } : e));
    } catch (error) {
      console.error('Error updating review count:', error);
    }
  }, [entries]);

  return { entries, loading, add, update, remove, incrementReviewCount, decrementReviewCount, refetch: fetch };
}

export function useGoals() {
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      setGoals(await list<LearningGoal>('learning_goals', {
        sort: [{ field: 'created_at', ascending: false }],
      }));
    } catch (error) {
      console.error('Error fetching goals:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const add = useCallback(async (g: Partial<LearningGoal>) => {
    try {
      await create<LearningGoal>('learning_goals', g);
      await fetch();
    } catch (error) {
      console.error('Error adding goal:', error);
    }
  }, [fetch]);

  const update = useCallback(async (id: string, g: Partial<LearningGoal>) => {
    try {
      await updateDocument<LearningGoal>('learning_goals', id, g);
      await fetch();
    } catch (error) {
      console.error('Error updating goal:', error);
    }
  }, [fetch]);

  const remove = useCallback(async (id: string) => {
    try {
      await removeDocument('learning_goals', id);
      await fetch();
    } catch (error) {
      console.error('Error deleting goal:', error);
    }
  }, [fetch]);

  return { goals, loading, add, update, remove, refetch: fetch };
}

export function useStats(entries: LearningEntry[]) {
  const [stats, setStats] = useState({
    totalEntries: 0,
    totalSubjects: 0,
    totalTopics: 0,
    needsReview: 0,
    streak: 0,
    weekEntries: 0,
    mostActiveSubject: null as string | null,
    neglectedSubjects: [] as string[],
    recentEntries: [] as LearningEntry[],
    heatmapData: {} as Record<string, number>,
    subjectDistribution: [] as { name: string; count: number }[],
    subjectInfoMap: {} as Record<string, SubjectInfo>,
    avgDifficulty: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (entries.length === 0) { setLoading(false); return; }

    const totalEntries = entries.length;
    const subjectNames = [...new Set(entries.map(e => e.subject.trim()))];
    const topicNames = [...new Set(entries.map(e => e.topic.trim()).filter(Boolean))];
    const needsReview = entries.filter(e => (e.review_count || 0) === 0).length;

    // Heatmap
    const heatmapData: Record<string, number> = {};
    entries.forEach(e => {
      if (e.date) heatmapData[e.date] = (heatmapData[e.date] || 0) + 1;
    });

    // Streak
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const ds = offsetDateStr(-i);
      if (heatmapData[ds]) streak++;
      else if (i > 0) break;
    }

    // Week entries
    const weekStr = offsetDateStr(-7);
    const weekEntries = entries.filter(e => e.date >= weekStr).length;

    // Subject distribution
    const subjectCounts: Record<string, number> = {};
    entries.forEach(e => {
      const name = e.subject.trim();
      subjectCounts[name] = (subjectCounts[name] || 0) + 1;
    });
    const subjectDistribution = Object.entries(subjectCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    const mostActiveSubject = subjectDistribution[0]?.name || null;

    // Subject info map
    const subjectInfoMap: Record<string, SubjectInfo> = {};
    subjectNames.forEach(name => {
      const sEntries = entries.filter(e => e.subject.trim() === name);
      const sTopics = [...new Set(sEntries.map(e => e.topic.trim()).filter(Boolean))];
      const lastStudied = sEntries.length
        ? sEntries.reduce((latest, e) => e.date > latest ? e.date : latest, '')
        : null;
      const twoWeeksStr = offsetDateStr(-14);
      const isNeglected = !lastStudied || lastStudied < twoWeeksStr;
      subjectInfoMap[name] = {
        name,
        entryCount: sEntries.length,
        topicCount: sTopics.length,
        topics: sTopics,
        lastStudied,
        isNeglected,
      };
    });

    const neglectedSubjects = subjectNames.filter(n => subjectInfoMap[n]?.isNeglected);
    const avgDifficulty = entries.length
      ? Math.round((entries.reduce((s, e) => s + (e.difficulty || 3), 0) / entries.length) * 10) / 10
      : 0;

    setStats({
      totalEntries,
      totalSubjects: subjectNames.length,
      totalTopics: topicNames.length,
      needsReview,
      streak,
      weekEntries,
      mostActiveSubject,
      neglectedSubjects,
      recentEntries: entries.slice(0, 10),
      heatmapData,
      subjectDistribution,
      subjectInfoMap,
      avgDifficulty,
    });
    setLoading(false);
  }, [entries]);

  return { stats, loading };
}
