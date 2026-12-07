// Screen 5: Health Home with the "notifications off" banner (FR-HN-02, NFR-HN-05)
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import notifee, { AuthorizationStatus } from '@notifee/react-native';
import { Card, Header, IconCircle, Screen } from '../components/ui';
import { formatTime } from '../health/format';
import { Preferences } from '../health/api';
import { computeSleepPlan } from '../health/sleepAlert';
import { colors, spacing, type } from '../theme';

type Props = {
  prefs: Preferences | null;
  firstClassAt: Date | null;        // from the timetable (Step 5); null = no class tomorrow
  onOpenSettings: () => void;       // -> ReminderSettings
  onOpenHistory: () => void;        // -> ReminderHistory
};

const Row = ({ glyph, title, sub, onPress }: { glyph: string; title: string; sub: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`}>
    <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
      <IconCircle glyph={glyph} />
      <View style={{ flex: 1 }}>
        <Text style={type.sub}>{title}</Text><Text style={type.small}>{sub}</Text>
      </View>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.babyBlue, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.brown, fontWeight: '700' }}>›</Text>
      </View>
    </Card>
  </Pressable>
);

export default function HealthHomeScreen({ prefs, firstClassAt, onOpenSettings, onOpenHistory }: Props) {
  const [allowed, setAllowed] = useState(true);
  const check = useCallback(async () => {
    const s = await notifee.getNotificationSettings();
    setAllowed(s.authorizationStatus >= AuthorizationStatus.AUTHORIZED);
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', st => st === 'active' && check()); // re-check after returning from phone settings
    return () => sub.remove();
  }, [check]);

  const plan = prefs
    ? computeSleepPlan(firstClassAt, { sleepHoursNeeded: prefs.sleepHoursNeeded, morningPrepMin: prefs.morningPrepMin, commuteMin: prefs.commuteMin, alertLeadMin: prefs.bedtimeAlertLeadMin })
    : null;

  return (
    <Screen>
      <Header title="Health" />
      <ScrollView>
        {!allowed && (
          <Card style={{ borderLeftWidth: 4, borderLeftColor: colors.warning }}>
            <Text style={type.sub}>⚠  Reminders are off</Text>
            <Text style={[type.small, { marginVertical: spacing.sm }]}>
              Turn on notifications to get eye-rest, stretch, water and sleep reminders.
            </Text>
            <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button"
              style={{ backgroundColor: colors.brown, alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 }}>
              <Text style={{ color: colors.onBrown, fontWeight: '700' }}>Open settings</Text>
            </Pressable>
          </Card>
        )}
        <Row glyph="🔔" title="Reminder settings" sub="Switches, intervals, sleep" onPress={onOpenSettings} />
        <Row glyph="◷" title="Reminder history" sub="See what you did" onPress={onOpenHistory} />
        <Card>
          <Text style={type.sub}>Tonight's bedtime</Text>
          {plan ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: colors.brown, flex: 1 }}>☾ {formatTime(plan.bedtimeAt)}</Text>
              <Text style={type.small}>{firstClassAt ? `First class ${formatTime(firstClassAt)}` : 'No class tomorrow'}</Text>
            </View>
          ) : (
            <Text style={[type.small, { marginTop: spacing.sm }]}>Loading your settings…</Text>
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}
