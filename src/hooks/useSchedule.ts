import { useState, useEffect, useCallback } from 'react';
import { create, list, remove as removeDocument, update as updateDocument } from '../lib/api';
import type { StudySchedule } from '../types';

export function useSchedule() {
  const [schedules, setSchedules] = useState<StudySchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const data = await list<StudySchedule>('study_schedules', {
        sort: [{ field: 'day_of_week', ascending: true }, { field: 'start_time', ascending: true }],
      });
      setSchedules(data);
      setError(null);
    } catch (error) {
      console.error('Error fetching schedules:', error);
      setError('Failed to load schedule');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSchedules(); }, [fetchSchedules]);

  const addSchedule = useCallback(async (schedule: Omit<StudySchedule, 'id' | 'created_at' | 'updated_at'>) => {
    try {
      const data = await create<StudySchedule>('study_schedules', schedule);
      setSchedules(prev => [...prev, data].sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time)));
      return data;
    } catch (error) {
      console.error('Error adding schedule:', error);
      return null;
    }
  }, []);

  const updateSchedule = useCallback(async (id: string, updates: Partial<StudySchedule>) => {
    try {
      const data = await updateDocument<StudySchedule>('study_schedules', id, updates);
      setSchedules(prev => prev.map(s => s.id === id ? data : s));
      return data;
    } catch (error) {
      console.error('Error updating schedule:', error);
      return null;
    }
  }, []);

  const deleteSchedule = useCallback(async (id: string) => {
    try {
      await removeDocument('study_schedules', id);
      setSchedules(prev => prev.filter(s => s.id !== id));
      return true;
    } catch (error) {
      console.error('Error deleting schedule:', error);
      return false;
    }
  }, []);

  return { schedules, loading, error, addSchedule, updateSchedule, deleteSchedule, refresh: fetchSchedules };
}
