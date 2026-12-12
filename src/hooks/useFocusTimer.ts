import { useState, useEffect, useCallback, useRef } from 'react';
import { create, list, remove as removeDocument } from '../lib/api';
import type { FocusSession } from '../types';

export function useFocusTimer() {
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await list<FocusSession>('focus_sessions', {
        sort: [{ field: 'started_at', ascending: false }],
        limit: 200,
      });
      setSessions(data);
      setError(null);
    } catch (error) {
      console.error('Error fetching focus sessions:', error);
      setError('Failed to load focus sessions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  const addSession = useCallback(async (session: Omit<FocusSession, 'id' | 'started_at'>) => {
    try {
      const data = await create<FocusSession>('focus_sessions', session);
      setSessions(prev => [data, ...prev]);
      return data;
    } catch (error) {
      console.error('Error adding focus session:', error);
      return null;
    }
  }, []);

  const deleteSession = useCallback(async (id: string) => {
    try {
      await removeDocument('focus_sessions', id);
      setSessions(prev => prev.filter(s => s.id !== id));
      return true;
    } catch (error) {
      console.error('Error deleting focus session:', error);
      return false;
    }
  }, []);

  return { sessions, loading, error, addSession, deleteSession, refresh: fetchSessions };
}

/**
 * Accurate countdown timer using wall-clock deltas.
 * Instead of decrementing timeLeft by 1 every second (which drifts when
 * the tab is backgrounded), we compute remaining time from the target
 * timestamp on each tick.
 */
export function useTimer() {
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isBreak, setIsBreak] = useState(false);
  const [totalFocusTime, setTotalFocusTime] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const targetEndRef = useRef<number>(0);
  const totalDurationRef = useRef<number>(25 * 60);
  const accumulatedFocusRef = useRef<number>(0);

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    const remaining = Math.max(0, Math.round((targetEndRef.current - Date.now()) / 1000));
    setTimeLeft(remaining);
    if (remaining <= 0) {
      clearTimer();
      setIsRunning(false);
      if (!isBreak && totalDurationRef.current > 0) {
        accumulatedFocusRef.current += totalDurationRef.current;
        setTotalFocusTime(accumulatedFocusRef.current);
      }
      targetEndRef.current = 0;
    }
  }, [clearTimer, isBreak]);

  const start = useCallback(() => {
    if (isRunning) return;
    setIsRunning(true);
    targetEndRef.current = Date.now() + timeLeft * 1000;
    clearTimer();
    intervalRef.current = setInterval(tick, 250);
  }, [isRunning, timeLeft, clearTimer, tick]);

  const pause = useCallback(() => {
    if (!isRunning) return;
    clearTimer();
    const remaining = Math.max(0, Math.round((targetEndRef.current - Date.now()) / 1000));
    setTimeLeft(remaining);
    setIsRunning(false);
    targetEndRef.current = 0;
  }, [clearTimer]);

  const reset = useCallback((minutes: number, breakMode = false) => {
    clearTimer();
    setTimeLeft(minutes * 60);
    setIsRunning(false);
    setIsBreak(breakMode);
    targetEndRef.current = 0;
    totalDurationRef.current = minutes * 60;
  }, [clearTimer]);

  const finish = useCallback(() => {
    clearTimer();
    let elapsed = 0;
    if (targetEndRef.current > 0 && !isBreak) {
      elapsed = Math.max(0, Math.round((Date.now() - (targetEndRef.current - totalDurationRef.current * 1000)) / 1000));
      if (elapsed > 0) {
        accumulatedFocusRef.current += elapsed;
        setTotalFocusTime(accumulatedFocusRef.current);
      }
    }
    setIsRunning(false);
    targetEndRef.current = 0;
    return elapsed;
  }, [clearTimer, isBreak]);

  // Handle visibility change — recompute timeLeft from wall clock
  useEffect(() => {
    function onVisibility() {
      if (document.hidden || !isRunning) return;
      tick();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isRunning, tick]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  return { timeLeft, isRunning, isBreak, totalFocusTime, start, pause, reset, finish };
}
