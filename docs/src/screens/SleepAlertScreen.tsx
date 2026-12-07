// Screen 3: Sleep Alert, opened by tapping the sleep reminder (FR-HN-15..23)
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, Header, PrimaryButton, Screen, SecondaryButton, TextLink } from '../components/ui';
import { Preferences } from '../health/api';
import { formatHours, formatTime } from '../health/format';
import { SNOOZE_MIN } from '../health/limits';
import { computeSleepPlan } from '../health/sleepAlert';
import { colors, radius, spacing, type } from '../theme';

type Props = {
  firstClassAt: Date | null;   // tomorrow's first class from the timetable (Step 5); null = no class
  prefs: Preferences;
  onGotIt: () => void;
  onSnooze: (minutes: number) => void;      // reschedule via notifications.ts
  onChangeSettings: () => void;
};

export default function SleepAlertScreen({ firstClassAt, prefs, onGotIt, onSnooze, onChangeSettings }: Props) {
  const plan = computeSleepPlan(firstClassAt, {
    sleepHoursNeeded: prefs.sleepHoursNeeded, morningPrepMin: prefs.morningPrepMin,
    commuteMin: prefs.commuteMin, alertLeadMin: prefs.bedtimeAlertLeadMin,
  });
  const rows: [string, string][] = plan.firstClassAt && plan.wakeUpAt ? [
    ['First class', formatTime(plan.firstClassAt)],
    ['Commute', `- ${prefs.commuteMin} min`],
    ['Morning prep', `- ${prefs.morningPrepMin} min`],
    ['Wake-up time', formatTime(plan.wakeUpAt)],
    ['Sleep needed', `- ${formatHours(prefs.sleepHoursNeeded)}`],
  ] : [];
  return (
    <Screen>
      <Header title="Sleep" />
      <ScrollView>
        <View style={{ backgroundColor: colors.brown, borderRadius: radius.lg, padding: spacing.xl, marginHorizontal: spacing.lg, marginBottom: spacing.lg, alignItems: 'center' }}>
          <Text style={[type.body, { color: colors.onBrown }]}>☾  Time to wind down</Text>
          <Text style={[type.hero, { marginTop: spacing.md }]} accessibilityLabel={`Bedtime ${formatTime(plan.bedtimeAt)}`}>
            {formatTime(plan.bedtimeAt)}
          </Text>
          <Text style={[type.small, { color: colors.onBrown }]}>Your bedtime tonight</Text>
          <Text style={[type.body, { color: colors.babyBlue, fontWeight: '700', marginTop: spacing.md, textAlign: 'center' }]}>
            {plan.firstClassAt ? `First class tomorrow: ${formatTime(plan.firstClassAt)}` : 'No class tomorrow, so we use a default bedtime.'}
          </Text>
        </View>

        {rows.length > 0 && (
          <Card>
            <Text style={[type.sub, { marginBottom: spacing.sm }]}>How we worked it out</Text>
            {rows.map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                <Text style={type.small}>{k}</Text><Text style={type.body}>{v}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.creamBorder, marginTop: spacing.sm }}>
              <Text style={[type.body, { fontWeight: '700' }]}>Bedtime</Text>
              <Text style={[type.body, { fontWeight: '700' }]}>{formatTime(plan.bedtimeAt)}</Text>
            </View>
          </Card>
        )}

        <PrimaryButton label="Got it" onPress={onGotIt} />
        <SecondaryButton label={`Snooze ${SNOOZE_MIN} minutes`} onPress={() => onSnooze(SNOOZE_MIN)} />
        <TextLink label="Change sleep settings" onPress={onChangeSettings} />
      </ScrollView>
    </Screen>
  );
}
