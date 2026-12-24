import { ProfileRepository } from '../../../../src/services/profileRepository';
import { ScheduleProfile } from '../types/profile';
import { isValidTime } from './timeUtils';

export interface ProfileProvider {
  getProfile(): Promise<ScheduleProfile>;
}

export const DEFAULT_PROFILE: ScheduleProfile = {
  studentType: 'day_scholar',
  wakeTime: '07:00',
  sleepTime: '23:00',
  travelMinutes: 0,
};

export function normalizeProfile(raw: Partial<ScheduleProfile> | null | undefined): ScheduleProfile {
  const value = raw ?? {};
  return {
    studentType: value.studentType === 'hostel' ? 'hostel' : 'day_scholar',
    wakeTime: typeof value.wakeTime === 'string' && isValidTime(value.wakeTime) ? value.wakeTime : DEFAULT_PROFILE.wakeTime,
    sleepTime: typeof value.sleepTime === 'string' && isValidTime(value.sleepTime) ? value.sleepTime : DEFAULT_PROFILE.sleepTime,
    travelMinutes: typeof value.travelMinutes === 'number' && Number.isFinite(value.travelMinutes) && value.travelMinutes >= 0 ? Math.round(value.travelMinutes) : 0,
  };
}

export const defaultProfileProvider: ProfileProvider = {
  async getProfile() {
    const profile = await ProfileRepository.getProfile();
    return normalizeProfile(profile ? {
      studentType: profile.archetype === 'hostel' ? 'hostel' : 'day_scholar',
      wakeTime: profile.lifestyleBoundaries.wakeTime,
      sleepTime: profile.lifestyleBoundaries.sleepTime,
      travelMinutes: profile.dayScholarDetails?.commuteMinutesOneWay ?? 0,
    } : null);
  },
};
