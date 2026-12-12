import { useState, useEffect, useCallback } from 'react';
import { create, list, update as updateDocument } from '../lib/api';
import type { SubjectMastery } from '../types';

export function useMastery() {
  const [mastery, setMastery] = useState<SubjectMastery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMastery = useCallback(async () => {
    setLoading(true);
    try {
      const data = await list<SubjectMastery>('subject_mastery', {
        sort: [{ field: 'proficiency', ascending: false }],
      });
      setMastery(data);
      setError(null);
    } catch (error) {
      console.error('Error fetching mastery:', error);
      setError('Failed to load mastery data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMastery(); }, [fetchMastery]);

  const upsertMastery = useCallback(async (subject: string, updates: Partial<SubjectMastery>) => {
    try {
      const [existing] = await list<SubjectMastery>('subject_mastery', {
        filters: { subject: { equals: subject } },
        limit: 1,
      });
      if (existing) {
        const data = await updateDocument<SubjectMastery>('subject_mastery', existing.id, updates);
        setMastery(prev => prev.map(m => m.id === existing.id ? data : m));
        return data;
      }
      const data = await create<SubjectMastery>('subject_mastery', { subject, ...updates });
      setMastery(prev => [...prev, data]);
      return data;
    } catch (error) {
      console.error('Error saving mastery:', error);
      return null;
    }
  }, []);

  return { mastery, loading, error, upsertMastery, refresh: fetchMastery };
}
