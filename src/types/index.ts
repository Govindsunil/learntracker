// Matches existing database schema

export interface LearningEntry {
  id: string;
  date: string;
  subject: string;
  topic: string;
  description: string;
  created_at: string;
  updated_at: string;
  tags: string[];
  modified_at: string;
  difficulty: number; // 1-5
  review_count: number;
  last_reviewed: string | null;
}

export interface Subject {
  id: string;
  name: string;
  created_at: string;
}

export interface LearningGoal {
  id: string;
  subject: string;
  goal_description: string;
  target_entries: number;
  current_entries: number;
  target_date: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ReviewItem {
  id: string;
  entry_id: string;
  review_due_date: string;
  interval_days: number;
  ease_factor: number;
  review_count: number;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PscExam {
  id: string;
  exam_name: string;
  exam_code: string;
  description: string;
  exam_type: string;
  notification_date: string | null;
  exam_date: string | null;
  created_at: string;
}

export interface PscSubject {
  id: string;
  exam_id: string;
  subject_name: string;
  subject_code: string;
  marks: number;
  created_at: string;
}

export interface PscSyllabusTopic {
  id: string;
  subject_id: string;
  topic_name: string;
  description: string;
  created_at: string;
}

export type TabId = 'dashboard' | 'daily-log' | 'subjects' | 'goals' | 'review' | 'schedule' | 'mastery' | 'focus' | 'achievements' | 'insights' | 'export' | 'shortcuts';

export interface Achievement {
  id: string;
  key: string;
  title: string;
  description: string;
  icon_name: string;
  category: 'streak' | 'volume' | 'mastery' | 'consistency' | 'milestone';
  threshold: number;
  unlocked_at: string | null;
  progress: number;
  progress_target: number;
}

export interface StudySchedule {
  id: string;
  day_of_week: number;
  subject: string;
  topic: string;
  start_time: string;
  duration_minutes: number;
  color: string;
  is_recurring: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudySession {
  id: string;
  schedule_id: string | null;
  session_date: string;
  subject: string;
  topic: string;
  start_time: string;
  duration_minutes: number;
  notes: string;
  completed: boolean;
  created_at: string;
}

export interface SubjectMastery {
  id: string;
  subject: string;
  proficiency: number;
  total_study_time: number;
  total_sessions: number;
  avg_difficulty: number;
  last_studied: string | null;
  streak_days: number;
  created_at: string;
  updated_at: string;
}

export interface FocusSession {
  id: string;
  subject: string;
  topic: string;
  duration_minutes: number;
  started_at: string;
  completed: boolean;
  notes: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  context_subject: string | null;
  context_topic: string | null;
  context_entry_ids: string[];
  created_at: string;
}
