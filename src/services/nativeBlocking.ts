import {NativeModules, Platform} from 'react-native';
import {StorageService} from '../storage/asyncStorageService';

type NativeBlockingModule = {
  configure: (enabled: boolean, packages: string[], domains: string[], expiresAt: number) => Promise<boolean>;
  openAccessibilitySettings: () => Promise<boolean>;
  isServiceEnabled: () => Promise<boolean>;
  capturePhoto: () => Promise<string | null>;
};

const native = NativeModules.KomoreBlocking as NativeBlockingModule | undefined;
const packageNames: Record<string, string> = {
  Instagram: 'com.instagram.android',
  TikTok: 'com.zhiliaoapp.musically',
  YouTube: 'com.google.android.youtube',
  Reddit: 'com.reddit.frontpage',
  Facebook: 'com.facebook.katana',
  X: 'com.twitter.android',
};

export const NativeBlocking = {
  available: Platform.OS === 'android' && !!native,
  async configure(enabled: boolean, apps: string[], domains: string[], expiresAt = 0) {
    if (Platform.OS !== 'android' || !native) return false;
    const packages = apps.map(app => packageNames[app] ?? app).filter(value => value.includes('.'));
    return native.configure(enabled, packages, domains, expiresAt);
  },
  async syncFocusBlocking(focusActive: boolean, expiresAt = 0) {
    if (Platform.OS !== 'android' || !native) return false;
    const rules = await StorageService.getItem<any>('@komore:blocks');
    const saved = rules || {enabled: false, apps: [], websites: []};
    return this.configure(Boolean(focusActive && saved.enabled), saved.apps || [], saved.websites || [], expiresAt);
  },
  async openSettings() {
    if (Platform.OS !== 'android' || !native) return false;
    return native.openAccessibilitySettings();
  },
  async isEnabled() {
    if (Platform.OS !== 'android' || !native) return false;
    return native.isServiceEnabled();
  },
  async capturePhoto() {
    if (Platform.OS !== 'android' || !native) {
      throw new Error('Camera capture is currently available in the Android app only.');
    }
    return native.capturePhoto();
  },
};
