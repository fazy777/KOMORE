export type StudentType = 'day_scholar' | 'hostel';

export interface ScheduleProfile {
  studentType: StudentType;
  /** Usual wake time in 24-hour HH:mm format. */
  wakeTime?: string;
  /** Usual bedtime in 24-hour HH:mm format. */
  sleepTime: string;
  /** One-way travel time to campus in minutes. */
  travelMinutes: number;
}
