import type {NavigatorScreenParams} from '@react-navigation/native';

export type MainTabParamList = {
  Hub: undefined;
  Classes: undefined;
  Timer: undefined;
  Analytics: undefined;
};

export type OfflineHubTab = 'account' | 'reminders' | 'blocking' | 'proof' | 'calendar';

export type RootStackParamList = {
  Auth: undefined;
  Onboarding: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  Dashboard: undefined;
  ProfileEdit: undefined;
  RoutineLog: undefined;
  RoutineAnalytics: undefined;
  Scheduling: undefined;
  Focus: undefined;
  Proof: undefined;
  OfflineHub: {initialTab?: OfflineHubTab} | undefined;
};
