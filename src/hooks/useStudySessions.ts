import { useState, useEffect, useCallback } from 'react';
import { create, list, remove as removeDocument, update as updateDocument } from '../lib/api';
import type { StudySession } from '../types';

export function useStudySessions() {
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      setSessions(await list<StudySession>('study_sessions', {
        sort: [{ field: 'session_date', ascending: false }],
        limit: 500,
      }));
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  const addSession = useCallback(async (session: Omit<StudySession, 'id' | 'created_at'>) => {
    try {
      const data = await create<StudySession>('study_sessions', session);
      setSessions(prev => [data, ...prev]);
      return data;
    } catch (error) {
      console.error('Error adding session:', error);
      return null;
    }
  }, []);

  const updateSession = useCallback(async (id: string, updates: Partial<StudySession>) => {
    try {
      const data = await updateDocument<StudySession>('study_sessions', id, updates);
      setSessions(prev => prev.map(s => s.id === id ? data : s));
      return data;
    } catch (error) {
      console.error('Error updating session:', error);
      return null;
    }
  }, []);

  const deleteSession = useCallback(async (id: string) => {
    try {
      await removeDocument('study_sessions', id);
      setSessions(prev => prev.filter(s => s.id !== id));
      return true;
    } catch (error) {
      console.error('Error deleting session:', error);
      return false;
    }
  }, []);

  return { sessions, loading, addSession, updateSession, deleteSession, refresh: fetchSessions };
}
