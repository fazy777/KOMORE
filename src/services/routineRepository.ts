import {RoutineLogEntry, TimeOfDayBlock} from '../types/routine';
import {StorageService} from '../storage/asyncStorageService';
import {STORAGE_KEYS} from '../storage/storageKeys';
import {supabase} from '../config/supabase';

type StudySessionRow = {
  id: string;
  user_id: string;
  title: string;
  started_at: string;
  duration_minutes: number;
  retention_minutes: number | null;
  focus_rating: number | null;
  bottleneck_category: string | null;
  bottleneck_notes: string | null;
  completed_successfully: boolean;
  time_of_day_block: TimeOfDayBlock;
  created_at: string;
};

const toLog = (row: StudySessionRow): RoutineLogEntry => ({
  id: row.id,
  studentId: row.user_id,
  title: row.title,
  date: row.started_at,
  timeOfDayBlock: row.time_of_day_block,
  durationMinutes: row.duration_minutes,
  retentionSpanMinutes: row.retention_minutes ?? 0,
  focusRating: (row.focus_rating ?? 1) as RoutineLogEntry['focusRating'],
  bottleneckCategory: (row.bottleneck_category ?? 'none') as RoutineLogEntry['bottleneckCategory'],
  bottleneckNotes: row.bottleneck_notes ?? undefined,
  completedSuccessfully: row.completed_successfully,
  createdAt: row.created_at,
});

const currentUserId = async (): Promise<string> => {
  const {data, error} = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Please sign in to access your study sessions.');
  return data.user.id;
};

export class RoutineRepository {
  /** Loads only the signed-in user's sessions from Supabase. */
  static async getLogs(): Promise<RoutineLogEntry[]> {
    const userId = await currentUserId();
    const {data, error} = await supabase
      .from('study_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('started_at', {ascending: false});
    if (error) throw error;
    return ((data || []) as StudySessionRow[]).map(toLog);
  }

  /** Saves a study session under the authenticated user's UUID. */
  static async addLog(entry: Omit<RoutineLogEntry, 'id' | 'createdAt'>): Promise<RoutineLogEntry> {
    const userId = await currentUserId();
    const {data, error} = await supabase
      .from('study_sessions')
      .insert({
        user_id: userId,
        title: entry.title,
        started_at: entry.date,
        duration_minutes: entry.durationMinutes,
        retention_minutes: entry.retentionSpanMinutes,
        focus_rating: entry.focusRating,
        bottleneck_category: entry.bottleneckCategory,
        bottleneck_notes: entry.bottleneckNotes ?? null,
        completed_successfully: entry.completedSuccessfully,
        time_of_day_block: entry.timeOfDayBlock,
      })
      .select('*')
      .single();
    if (error) throw error;
    return toLog(data as StudySessionRow);
  }

  static async deleteLog(id: string): Promise<boolean> {
    const userId = await currentUserId();
    const {error} = await supabase.from('study_sessions').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;
    return true;
  }

  static async getLogsByStudent(studentId: string): Promise<RoutineLogEntry[]> {
    const userId = await currentUserId();
    if (studentId !== userId) return [];
    return this.getLogs();
  }

  /** Clears only the signed-in user's cloud sessions. */
  static async clearLogs(): Promise<boolean> {
    try {
      const userId = await currentUserId();
      const {error} = await supabase.from('study_sessions').delete().eq('user_id', userId);
      if (error) throw error;
      return true;
    } catch (error: any) {
      // Keeps the existing repository test/dev reset behavior when no user is signed in.
      if (error?.message === 'Please sign in to access your study sessions.') {
        return StorageService.removeItem(STORAGE_KEYS.ROUTINE_LOGS);
      }
      throw error;
    }
  }
}
