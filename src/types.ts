/**
 * Saarthi AI (Offline-First Smart Educational Assistant) Typescript Types
 */

export type LanguageCode = "en" | "hi" | "mr";

export interface UserProfile {
  userId: string;
  name: string;
  grade: string;
  language?: LanguageCode;
  avatar?: string; // Avatar avatar index or character profile (e.g., 'guru', 'explorer', 'polymath')
  avatarUrl?: string;
  bio?: string;
  email?: string;
  learningStreak: number;
  lastActiveDate?: string; // ISO date string
  questionsAsked: number;
  quizzesTaken: number;
  averageScore: number; // Percentage
}

export interface ChatSession {
  id: string; // Session ID (can be local UUID or firestore ID)
  userId: string;
  title: string;
  createdAt: string; // ISO date
  updatedAt: string; // ISO date
  isSynced?: boolean;
}

export interface Citation {
  sourceId: string;
  sourceTitle: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string; // ISO date
  citations?: Citation[];
  isSynced?: boolean;
}

export interface AppDocument {
  id: string;
  userId: string;
  title: string;
  size: number; // in bytes
  type: string; // 'pdf' | 'txt' | 'png' | 'jpg'
  uploadDate: string; // ISO date
  textContent: string; // Extracted OCR or text
  summary?: string;
  isSynced?: boolean;
}

export interface Note {
  id: string;
  userId: string;
  title: string;
  summary: string;
  keyConcepts: string[];
  definitions: { term: string; definition: string }[];
  importantFacts: string[];
  contentMarkdown?: string;
  createdAt: string; // ISO date
  updatedAt: string; // ISO date
  isSynced?: boolean;
}

export type QuestionType = "mcq" | "fill_in_the_blank" | "short_answer";

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  questionText: string;
  options?: string[]; // for MCQs
  correctAnswer: string; // Correct answer text or option index
  explanation?: string;
}

export interface Quiz {
  id: string;
  userId: string;
  title: string;
  questions: QuizQuestion[];
  score: number; // actual score on completion
  maxScore: number;
  answers: Record<string, string>; // Maps questionId -> studentAnswer
  completed: boolean;
  completedAt?: string; // ISO date
  isSynced?: boolean;
}

export interface SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null; // ISO Date or formatted hours
  pendingSyncCount: number;
}

export interface SyncQueueItem {
  id: string;
  userId: string;
  action: "create" | "update" | "delete";
  collection: "users" | "chats" | "messages" | "documents" | "notes" | "quizzes";
  docId: string;
  parentId?: string; // e.g., chatId for messages sub-collection
  payload: any;
  timestamp: string;
}

export interface AppSettings {
  theme: "light" | "dark";
  language: LanguageCode;
  speechSpeed: number; // e.g., 1.0 (0.5 to 2.0)
  autoSpeak: boolean;
  offlineSyncEnabled: boolean;
}
