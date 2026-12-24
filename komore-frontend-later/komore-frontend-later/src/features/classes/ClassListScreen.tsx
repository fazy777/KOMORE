import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Chip } from '../../components/FormControls';
import { colors } from '../../components/theme';
import { ClassItem } from '../../types/schedule';
import { SchedulingStackParamList } from '../scheduling/navigationTypes';
import {listClasses} from './classService';
import {connectGoogleCalendar, syncGoogleCalendar} from './googleCalendarService';

type Props = NativeStackScreenProps<SchedulingStackParamList, 'ClassList'>;

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function ClassListScreen({ navigation }: Props): React.JSX.Element {
  const [day, setDay] = useState(1);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [calendarBusy, setCalendarBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listClasses().then(setClasses);
    }, []),
  );

  const connectCalendar = async () => {
    setCalendarBusy(true);
    try {
      await connectGoogleCalendar();
      const summary = await syncGoogleCalendar();
      const refreshed = await listClasses();
      setClasses(refreshed);
      Alert.alert(
        'Google Calendar synced',
        `${summary.added} added · ${summary.updated} updated${summary.skipped ? ` · ${summary.skipped} skipped` : ''}. Calendar events are imported as one-off classes.`,
      );
    } catch (error: any) {
      Alert.alert('Google Calendar', error?.message || 'Could not connect or sync Google Calendar.');
    } finally {
      setCalendarBusy(false);
    }
  };

  const syncCalendar = async () => {
    setCalendarBusy(true);
    try {
      const summary = await syncGoogleCalendar();
      setClasses(await listClasses());
      Alert.alert('Google Calendar synced', `${summary.added} added · ${summary.updated} updated${summary.skipped ? ` · ${summary.skipped} skipped` : ''}.`);
    } catch (error: any) {
      Alert.alert('Google Calendar', error?.message || 'Could not sync Google Calendar.');
    } finally {
      setCalendarBusy(false);
    }
  };

  const weekly = classes.filter(c => !c.specificDate && c.dayOfWeek === day);
  const oneOff = classes.filter(c => c.specificDate);

  const card = (c: ClassItem) => (
    <Pressable
      key={c.id}
      style={styles.card}
      onPress={() => navigation.navigate('ClassForm', { classId: c.id })}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>{c.title}</Text>
        <Text style={styles.lock}>🔒</Text>
      </View>
      <Text style={styles.meta}>
        {c.specificDate ? `${c.specificDate} · ` : ''}
        {c.startTime} - {c.endTime}
        {c.location ? ` · ${c.location}` : ''}
      </Text>
      <Text style={styles.meta}>
        {c.kind === 'lab' ? 'Lab' : 'Class'} ·{' '}
        {c.source === 'google_calendar' ? 'Google Calendar' : 'Manual'}
      </Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.chips}>
        {DAYS.map((d, i) => (
          <Chip key={d} label={d} on={day === i + 1} onPress={() => setDay(i + 1)} />
        ))}
      </View>

      {weekly.length === 0 ? (
        <Text style={styles.empty}>No classes on this day.</Text>
      ) : (
        weekly.map(card)
      )}

      {oneOff.length > 0 && (
        <>
          <Text style={styles.section}>One-off and synced events</Text>
          {oneOff.map(card)}
        </>
      )}

      <Button title="+ Add class" variant="primary" onPress={() => navigation.navigate('ClassForm')} />
      <Button
        title={calendarBusy ? 'Connecting…' : 'Connect and import Google Calendar'}
        onPress={() => void connectCalendar()}
        disabled={calendarBusy}
      />
      <Button
        title={calendarBusy ? 'Syncing…' : 'Sync Google Calendar'}
        onPress={() => void syncCalendar()}
        disabled={calendarBusy}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  card: {
    backgroundColor: colors.cardLocked,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  cardTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  lock: { fontSize: 13 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  empty: { color: colors.muted, marginVertical: 20, textAlign: 'center' },
  section: { color: colors.accent, fontWeight: '700', marginTop: 14, marginBottom: 8 },
});
