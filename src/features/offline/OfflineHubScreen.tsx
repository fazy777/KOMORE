import React, {useEffect, useState} from 'react';
import {Alert, AppState, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootStackParamList} from '../../types/navigation';
import {NativeBlocking} from '../../services/nativeBlocking';
import {OfflineFeatures, ReminderKind} from '../../services/offlineFeatures';
import {ProfileRepository} from '../../services/profileRepository';
import {supabase} from '../../config/supabase';
import {UserProfile} from '../../types/profile';

type Tab = 'account' | 'reminders' | 'blocking' | 'proof' | 'calendar';
type Reminder = {kind: string; enabled: boolean; intervalMinutes: number};
type BlockRules = {enabled: boolean; apps: string[]; websites: string[]};
type Props = NativeStackScreenProps<RootStackParamList, 'OfflineHub'>;
const tabs: Tab[] = ['account', 'reminders', 'blocking', 'proof', 'calendar'];
const apps = ['Instagram', 'TikTok', 'YouTube', 'Reddit', 'Facebook', 'X'];
const reminderNames: Record<string, string> = {hydration: 'Hydration', stretch: 'Stretch break', eyeRest: 'Eye rest', sleep: 'Sleep wind-down'};

const SmallButton = ({title, onPress, secondary = false}: {title: string; onPress: () => void; secondary?: boolean}) => (
  <TouchableOpacity style={[styles.button, secondary && styles.buttonSecondary]} onPress={onPress}>
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>
  </TouchableOpacity>
);

export const OfflineHubScreen: React.FC<Props> = ({navigation, route}) => {
  const [tab, setTab] = useState<Tab>(route.params?.initialTab ?? 'blocking');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [rules, setRules] = useState<BlockRules>({enabled: false, apps: [], websites: []});
  const [domain, setDomain] = useState('');
  const [task, setTask] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofs, setProofs] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [serviceEnabled, setServiceEnabled] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      ProfileRepository.getProfile(),
      OfflineFeatures.reminders(),
      OfflineFeatures.blocks(),
      OfflineFeatures.proofs(),
      OfflineFeatures.calendar(),
      NativeBlocking.isEnabled(),
    ]).then(([savedProfile, savedReminders, savedRules, savedProofs, savedEvents, accessibilityEnabled]) => {
      if (!alive) return;
      setProfile(savedProfile);
      setReminders(savedReminders);
      setRules(savedRules);
      setProofs(savedProofs);
      setEvents(savedEvents);
      setServiceEnabled(accessibilityEnabled);
    }).catch(() => Alert.alert('Could not load local data', 'Please reopen this screen and try again.'))
      .finally(() => alive && setLoading(false));
    return () => {alive = false;};
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') NativeBlocking.isEnabled().then(setServiceEnabled).catch(() => setServiceEnabled(false));
    });
    return () => subscription.remove();
  }, []);

  const run = async (action: () => Promise<any>, message = 'Saved on this device.') => {
    try {
      return await action();
    } catch (error: any) {
      Alert.alert('Please check this', error?.message || 'The change could not be saved.');
      return null;
    }
  };

  const toggleReminder = async (kind: string, enabled: boolean) => {
    const current = reminders.find(item => item.kind === kind);
    const updated = await run(() => OfflineFeatures.saveReminder(kind as ReminderKind, enabled, current?.intervalMinutes ?? 45));
    if (updated) setReminders(updated);
  };

  const saveRules = async (next: BlockRules) => {
    setRules(next);
    await OfflineFeatures.saveBlocks(next);
    const permissionEnabled = await NativeBlocking.isEnabled().catch(() => false);
    setServiceEnabled(permissionEnabled);
    const ok = await NativeBlocking.configure(false, next.apps, next.websites);
    if (next.enabled && NativeBlocking.available && !permissionEnabled) {
      Alert.alert('One more step', 'Allow Komore Focus Blocking in Android Accessibility settings, then return to Komore. No account or internet is required.', [
        {text: 'Not now', style: 'cancel'},
        {text: 'Open settings', onPress: () => {NativeBlocking.openSettings().catch(() => undefined);}},
      ]);
    } else if (next.enabled && !ok) {
      Alert.alert('Android blocking unavailable', 'Blocking needs the installed Android app. Your selected apps are still saved locally.');
    }
  };

  const addDomain = async () => {
    const updated = await run(() => OfflineFeatures.addWebsite(domain));
    if (updated) {
      setRules(updated);
      setDomain('');
      await NativeBlocking.configure(false, updated.apps, updated.websites);
    }
  };

  const submitProofNote = async () => {
    const item = await run(() => OfflineFeatures.addProof(task, proofNote));
    if (item) {
      setProofs(await OfflineFeatures.proofs());
      setTask('');
      setProofNote('');
      Alert.alert('Saved', 'Your proof note was saved locally. To capture an image, use the Photo Proof screen from the Hub.');
    }
  };

  const clearForNextUser = () => {
    Alert.alert(
      'Clear this device for another user?',
      'This signs out and clears this device’s profile, focus timer, photo proof, and local settings. Cloud study history stays with your account.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Clear and restart', style: 'destructive', onPress: async () => {
          await NativeBlocking.configure(false, [], [], 0).catch(() => false);
          await ProfileRepository.clearProfile();
          await supabase.auth.signOut();
          navigation.replace('Auth');
        }},
      ],
    );
  };

  if (loading) return <View style={styles.loading}><Text style={styles.copy}>Loading settings…</Text></View>;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>KOMORE SETTINGS</Text>
      <Text style={styles.title}>Your study setup</Text>
      <Text style={styles.copy}>Your profile and study data stay on this device. No database or account signup is required.</Text>
      <View style={styles.tabs}>
        {tabs.map(item => (
          <TouchableOpacity key={item} onPress={() => setTab(item)}>
            <Text style={[styles.tab, tab === item && styles.active]}>{item.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'account' && <View>
        <Text style={styles.section}>THIS DEVICE’S PROFILE</Text>
        <View style={styles.card}>
          <Text style={styles.rowText}>{profile?.name || 'Student profile not set up'}</Text>
          {!!profile?.email && <Text style={styles.helper}>{profile.email}</Text>}
          {!!profile?.university && <Text style={styles.helper}>{profile.university}</Text>}
          <Text style={[styles.helper, {marginTop: 10}]}>Study history is stored locally for this profile. Clear it before another person starts using this device.</Text>
        </View>
        <SmallButton title="Clear this device for another user" onPress={clearForNextUser} secondary />
      </View>}

      {tab === 'reminders' && <View>
        <Text style={styles.section}>WELLNESS REMINDERS</Text>
        <Text style={styles.copy}>These are preferences only; reminders do not notify while Komore is closed.</Text>
        {reminders.map(item => <View style={styles.row} key={item.kind}>
          <View style={{flex: 1}}><Text style={styles.rowText}>{reminderNames[item.kind] || item.kind}</Text><Text style={styles.helper}>{item.kind === 'sleep' ? 'Wind-down suggestion' : `Every ${item.intervalMinutes} minutes`}</Text></View>
          <Switch value={item.enabled} onValueChange={value => void toggleReminder(item.kind, value)} trackColor={{true: '#588157', false: '#D7D8CC'}} />
        </View>)}
      </View>}

      {tab === 'blocking' && <View>
        <Text style={styles.section}>FOCUS APP BLOCKING</Text>
        <Text style={styles.copy}>Choose apps, enable Accessibility once, then start the focus timer. No account or internet is needed.</Text>
        <View style={styles.row}>
          <View style={{flex: 1}}><Text style={styles.rowText}>Enable during focus</Text><Text style={styles.helper}>{NativeBlocking.available ? (serviceEnabled ? 'Android permission is enabled' : 'Android Accessibility permission needed') : 'Android app required'}</Text></View>
          <Switch value={rules.enabled} onValueChange={value => void saveRules({...rules, enabled: value})} trackColor={{true: '#588157', false: '#D7D8CC'}} />
        </View>
        <Text style={styles.label}>Apps to block</Text>
        {apps.map(app => <View key={app} style={styles.row}><Text style={styles.rowText}>{app}</Text><Switch value={rules.apps.includes(app)} onValueChange={value => void saveRules({...rules, apps: value ? [...rules.apps, app] : rules.apps.filter(x => x !== app)})} trackColor={{true: '#588157', false: '#D7D8CC'}} /></View>)}
        <Text style={styles.label}>Blocked websites</Text>
        <View style={styles.addRow}><TextInput style={[styles.input, {flex: 1}]} value={domain} onChangeText={setDomain} placeholder="example.com" placeholderTextColor="#6B786B" autoCapitalize="none"/><TouchableOpacity style={styles.addButton} onPress={() => void addDomain()}><Text style={styles.buttonText}>Add</Text></TouchableOpacity></View>
        {rules.websites.length === 0 ? <Text style={styles.helper}>No website rules yet.</Text> : rules.websites.map(item => <TouchableOpacity key={item} style={styles.domain} onPress={() => void saveRules({...rules, websites: rules.websites.filter(x => x !== item)})}><Text style={styles.rowText}>{item}</Text><Text style={styles.remove}>Remove</Text></TouchableOpacity>)}
      </View>}

      {tab === 'proof' && <View>
        <Text style={styles.section}>LOCAL PROOF NOTES</Text>
        <Text style={styles.copy}>For a photo, open Photo Proof from the Hub. These fields save a short text note only.</Text>
        <TextInput style={styles.input} value={task} onChangeText={setTask} placeholder="Task name" placeholderTextColor="#6B786B" />
        <TextInput style={[styles.input, styles.multiline]} value={proofNote} onChangeText={setProofNote} multiline placeholder="Describe your work" placeholderTextColor="#6B786B" />
        <SmallButton title="Save proof note" onPress={() => void submitProofNote()} />
        {proofs.map(item => <View style={styles.card} key={item.id}><Text style={styles.rowText}>{item.task}</Text><Text style={styles.helper}>{item.note}</Text><Text style={item.status === 'approved' ? styles.approved : item.status === 'rejected' ? styles.rejected : styles.pending}>{item.status.toUpperCase()}</Text></View>)}
      </View>}

      {tab === 'calendar' && <View>
        <Text style={styles.section}>CALENDAR</Text>
        <Text style={styles.copy}>Calendar sync is currently a local demo and is not connected to Google Calendar.</Text>
        <SmallButton title="Add sample calendar event" onPress={() => void run(OfflineFeatures.mockSync).then(async result => {if (result) setEvents(await OfflineFeatures.calendar());})} />
        {events.map(item => <View style={styles.card} key={item.id}><Text style={styles.rowText}>{item.title}</Text><Text style={styles.helper}>{item.source} · {new Date(item.date).toLocaleString()}</Text></View>)}
      </View>}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F7F5EE'},
  content: {padding: 20, paddingBottom: 40},
  loading: {flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F7F5EE'},
  eyebrow: {color: '#588157', fontWeight: '800', letterSpacing: 1},
  title: {color: '#28422B', fontSize: 28, fontWeight: '800', marginVertical: 10},
  copy: {color: '#6B786B', lineHeight: 21, marginVertical: 8},
  tabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 18},
  tab: {color: '#6B786B', fontSize: 10, fontWeight: '800'},
  active: {color: '#588157'},
  section: {fontSize: 11, color: '#6B786B', fontWeight: '800', letterSpacing: 1, marginBottom: 8},
  label: {color: '#647363', marginTop: 12, marginBottom: 4},
  input: {backgroundColor: '#FFFFFF', color: '#28422B', borderRadius: 10, padding: 13, marginVertical: 5},
  multiline: {minHeight: 86, textAlignVertical: 'top'},
  button: {backgroundColor: '#588157', padding: 13, borderRadius: 10, alignItems: 'center', marginVertical: 6},
  buttonSecondary: {backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E2D8'},
  buttonText: {color: '#FFFFFF', fontWeight: '800'},
  secondaryText: {color: '#28422B'},
  row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E5E2D8', marginVertical: 5},
  rowText: {color: '#28422B', fontSize: 14, fontWeight: '700'},
  helper: {color: '#6B786B', fontSize: 12, lineHeight: 18, marginTop: 3},
  addRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  addButton: {backgroundColor: '#588157', padding: 14, borderRadius: 10},
  domain: {flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 9, marginVertical: 3},
  remove: {color: '#B42336', fontSize: 12},
  card: {backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E5E2D8', padding: 13, marginTop: 8},
  pending: {color: '#805A14', fontSize: 11, fontWeight: '800', marginTop: 8},
  approved: {color: '#347A51', fontSize: 11, fontWeight: '800', marginTop: 8},
  rejected: {color: '#B42336', fontSize: 11, fontWeight: '800', marginTop: 8},
});
