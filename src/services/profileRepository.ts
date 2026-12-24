import {UserProfile} from '../types/profile';
import {StorageService} from '../storage/asyncStorageService';
import {STORAGE_KEYS} from '../storage/storageKeys';

const USER_DATA_KEYS = [
  STORAGE_KEYS.USER_PROFILE,
  STORAGE_KEYS.ROUTINE_LOGS,
  STORAGE_KEYS.APP_SETTINGS,
  '@komore:auth',
  '@komore:reminders',
  '@komore:blocks',
  '@komore:proofs',
  '@komore:calendar',
  '@komore:focus_sessions',
  'komore.focus.session',
  'komore.focus.settings',
  'komore.proof.photo',
];

export class ProfileRepository {
  static async getProfile(): Promise<UserProfile | null> {
    return await StorageService.getItem<UserProfile>(STORAGE_KEYS.USER_PROFILE);
  }

  static async saveProfile(profile: UserProfile): Promise<boolean> {
    const updated: UserProfile = {...profile, updatedAt: new Date().toISOString()};
    return await StorageService.setItem(STORAGE_KEYS.USER_PROFILE, updated);
  }

  static async updateProfile(partial: Partial<UserProfile>): Promise<UserProfile | null> {
    const current = await this.getProfile();
    if (!current) return null;
    const updated: UserProfile = {...current, ...partial, updatedAt: new Date().toISOString()};
    const success = await this.saveProfile(updated);
    return success ? updated : null;
  }

  /** Clears this device's profile and user-created content before another person starts fresh. */
  static async clearProfile(): Promise<boolean> {
    const results = await Promise.all(USER_DATA_KEYS.map(key => StorageService.removeItem(key)));
    return results.every(Boolean);
  }

  static async isOnboarded(): Promise<boolean> {
    const profile = await this.getProfile();
    return !!profile && profile.isOnboarded;
  }
}
