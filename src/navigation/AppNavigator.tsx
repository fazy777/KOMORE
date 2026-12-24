import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Image, Linking, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {NavigationContainer, DefaultTheme, createNavigationContainerRef, useNavigation} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {RootStackParamList, MainTabParamList} from '../types/navigation';
import {ProfileRepository} from '../services/profileRepository';
import {supabase} from '../config/supabase';
import {completeAuthCallback} from '../services/authDeepLink';
import {AuthScreen} from '../features/auth/AuthScreen';
import {OnboardingScreen} from '../features/onboarding/screens/OnboardingScreen';
import {DashboardScreen} from '../features/dashboard/screens/DashboardScreen';
import {RoutineLoggerScreen} from '../features/routine/screens/RoutineLoggerScreen';
import {RoutineAnalyticsScreen} from '../features/routine/screens/RoutineAnalyticsScreen';
import SchedulingNavigator from '../../komore-frontend-later/komore-frontend-later/src/features/scheduling/SchedulingNavigator';
import {FocusScreen} from '../features/focus/FocusScreen';
import {ProofScreen} from '../features/proof/ProofScreen';
import {OfflineHubScreen} from '../features/offline/OfflineHubScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();
const KomoreIcon = require('../assets/komore-icon.png');

const KomoreTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#F7F5EE',
    card: '#FFFFFF',
    text: '#28422B',
    border: '#E5E2D8',
    primary: '#588157',
  },
};

const tabGlyphs: Record<keyof MainTabParamList, string> = {
  Hub: '⌂',
  Classes: '▣',
  Timer: '◷',
  Analytics: '⌁',
};

const MainTabs: React.FC = () => (
  <Tabs.Navigator
    screenOptions={({route}) => ({
      headerShown: false,
      tabBarActiveTintColor: '#588157',
      tabBarInactiveTintColor: '#788174',
      tabBarStyle: styles.tabBar,
      tabBarLabelStyle: styles.tabLabel,
      tabBarIcon: ({color}) => <Text style={[styles.tabGlyph, {color}]}>{tabGlyphs[route.name]}</Text>,
    })}>
    <Tabs.Screen name="Hub" component={DashboardScreen as React.ComponentType<any>} options={{title: 'Hub'}} />
    <Tabs.Screen name="Classes" component={SchedulingNavigator as React.ComponentType<any>} options={{title: 'Classes'}} />
    <Tabs.Screen name="Timer" component={FocusScreen} options={{title: 'Timer'}} />
    <Tabs.Screen name="Analytics" component={RoutineAnalyticsScreen as React.ComponentType<any>} options={{title: 'Analytics'}} />
  </Tabs.Navigator>
);

const BrandTitle = () => (
  <View style={styles.brandTitle}>
    <Image source={KomoreIcon} style={styles.brandIcon} />
    <Text style={styles.brandText}>Komore Focus Hub</Text>
  </View>
);

const AccountButton = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Open account"
      style={styles.accountButton}
      onPress={() => navigation.navigate('OfflineHub', {initialTab: 'account'})}>
      <View style={styles.personHead} />
      <View style={styles.personBody} />
    </TouchableOpacity>
  );
};

export const AppNavigator: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList>('Auth');

  useEffect(() => {
    let alive = true;
    const routeForCurrentSession = async (): Promise<keyof RootStackParamList> => {
      const {data} = await supabase.auth.getSession();
      if (!data.session) return 'Auth';
      return (await ProfileRepository.isOnboarded()) ? 'Main' : 'Onboarding';
    };
    const handleUrl = async (url: string, fromInitialLoad = false) => {
      try {
        const completed = await completeAuthCallback(url);
        if (!completed) return;
        const route = await routeForCurrentSession();
        if (!alive) return;
        if (fromInitialLoad) {
          setInitialRoute(route);
        } else if (navigationRef.isReady()) {
          navigationRef.resetRoot({index: 0, routes: [{name: route}]});
        }
      } catch (error: any) {
        if (alive) Alert.alert('Email confirmation', error?.message || 'Could not complete email confirmation. Please return to Komore and sign in.');
      }
    };
    const subscription = Linking.addEventListener('url', ({url}) => {void handleUrl(url);});
    const initialize = async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) await handleUrl(initialUrl, true);
        const route = await routeForCurrentSession();
        if (alive) setInitialRoute(route);
      } catch {
        if (alive) setInitialRoute('Auth');
      } finally {
        if (alive) setLoading(false);
      }
    };
    void initialize();
    return () => {alive = false; subscription.remove();};
  }, []);

  if (loading) {
    return (
      <View style={styles.splashContainer}>
        <ActivityIndicator size="large" color="#588157" />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} theme={KomoreTheme}>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerStyle: {backgroundColor: '#F7F5EE'},
          headerTintColor: '#28422B',
          headerTitleStyle: {fontWeight: '700', color: '#28422B'},
          headerShadowVisible: false,
          contentStyle: {backgroundColor: '#F7F5EE'},
        }}>
        <Stack.Screen name="Auth" component={AuthScreen} options={{headerShown: false}} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{headerShown: false}} />
        <Stack.Screen
          name="Main"
          component={MainTabs}
          options={{
            headerTitle: () => <BrandTitle />,
            headerRight: () => <AccountButton />,
            headerBackVisible: false,
          }}
        />
        <Stack.Screen name="RoutineLog" component={RoutineLoggerScreen} options={{title: 'Log Study Session'}} />
        <Stack.Screen name="Proof" component={ProofScreen} options={{title: 'Task Proof'}} />
        <Stack.Screen name="OfflineHub" component={OfflineHubScreen} options={{title: 'Account & Settings'}} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  splashContainer: {flex: 1, backgroundColor: '#F7F5EE', justifyContent: 'center', alignItems: 'center'},
  brandTitle: {flexDirection: 'row', alignItems: 'center', gap: 8},
  brandIcon: {width: 30, height: 30, borderRadius: 7},
  brandText: {color: '#28422B', fontSize: 16, fontWeight: '800'},
  accountButton: {width: 34, height: 34, borderRadius: 17, backgroundColor: '#E8EFE4', borderWidth: 1, borderColor: '#D7E1D2', alignItems: 'center', justifyContent: 'center', marginRight: 8},
  personHead: {width: 8, height: 8, borderRadius: 4, backgroundColor: '#588157', marginTop: 3},
  personBody: {width: 16, height: 8, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: '#588157', marginTop: 2},
  tabBar: {height: 66, paddingTop: 5, paddingBottom: 5, backgroundColor: '#FBFAF6', borderTopColor: '#E5E2D8'},
  tabLabel: {fontSize: 11, fontWeight: '600', marginTop: -2},
  tabGlyph: {fontSize: 23, lineHeight: 25, fontWeight: '600'},
});
