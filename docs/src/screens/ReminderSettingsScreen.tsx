// Screen 1: Reminder Settings (FR-HN-32..37). Limits come from src/health/limits.ts (reminder-rules.md section 2).
import React from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Card, ErrorNote, Header, IconCircle, Screen, Stepper } from '../components/ui';
import { HealthApi, Preferences } from '../health/api';
import { formatHHmm, formatHours, shiftTime } from '../health/format';
import { LimitKey } from '../health/limits';
import { usePreferences } from '../health/useHealthData';
import { colors, spacing, type } from '../theme';
import { DEFAULT_QUIET } from '../health/limits';

type Props = { api: HealthApi; onBack: () => void };

const Toggle = ({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) => (
  <Switch value={value} onValueChange={onChange} accessibilityLabel={label}
    trackColor={{ false: colors.creamBorder, true: colors.brown }} thumbColor={value ? colors.cream : colors.creamLight} />
);

export default function ReminderSettingsScreen({ api, onBack }: Props) {
  const { prefs, error, update, step, reload } = usePreferences(api);
  if (!prefs) {
    return (
      <Screen><Header title="Reminders" onBack={onBack} />
        {error ? <ErrorNote message={error} onRetry={reload} /> : <Text style={[type.small, { padding: spacing.lg }]}>Loading…</Text>}
      </Screen>
    );
  }

  const stepper = (label: string, key: LimitKey, text: string, disabled: boolean) => (
    <Stepper label={label} value={text} disabled={disabled} onMinus={() => step(key, -1)} onPlus={() => step(key, 1)} />
  );
  const interval = (name: string, glyph: string, on: keyof Preferences, key: LimitKey) => (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconCircle glyph={glyph} />
        <Text style={[type.sub, { flex: 1 }]}>{name}</Text>
        <Toggle label={`${name} reminders`} value={prefs[on] as boolean} onChange={v => update({ [on]: v })} />
      </View>
      {stepper('Remind me every', key, `${prefs[key]} min`, !prefs[on])}
    </Card>
  );

  const qStart = prefs.quietStart ?? DEFAULT_QUIET.start;
  const qEnd = prefs.quietEnd ?? DEFAULT_QUIET.end;
  const off = !prefs.sleepEnabled;

  return (
    <Screen>
      <Header title="Reminders" onBack={onBack} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
        {error && <ErrorNote message={error} />}
        {interval('Eye-rest', '◉', 'eyeRestEnabled', 'eyeRestIntervalMin')}
        {interval('Stretch', '✦', 'stretchEnabled', 'stretchIntervalMin')}
        {interval('Water', '💧', 'waterEnabled', 'waterIntervalMin')}

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconCircle glyph="☾" />
            <Text style={[type.sub, { flex: 1 }]}>Sleep</Text>
            <Toggle label="Sleep reminders" value={prefs.sleepEnabled} onChange={v => update({ sleepEnabled: v })} />
          </View>
          {stepper('Sleep hours needed', 'sleepHoursNeeded', formatHours(prefs.sleepHoursNeeded), off)}
          {stepper('Morning prep', 'morningPrepMin', `${prefs.morningPrepMin} min`, off)}
          {stepper('Commute', 'commuteMin', `${prefs.commuteMin} min`, off)}
          {stepper('Alert before bedtime', 'bedtimeAlertLeadMin', `${prefs.bedtimeAlertLeadMin} min`, off)}
        </Card>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[type.sub, { flex: 1 }]}>Quiet hours</Text>
            <Toggle label="Quiet hours" value={prefs.quietEnabled} onChange={v => update({ quietEnabled: v })} />
          </View>
          <Text style={[type.small, { marginTop: spacing.sm }]}>
            From {formatHHmm(qStart)} to {formatHHmm(qEnd)}. Eye-rest, stretch and water stay silent. Sleep reminders still arrive.
          </Text>
          {prefs.quietEnabled && (
            <>
              <Stepper label="From" value={formatHHmm(qStart)} onMinus={() => update({ quietStart: shiftTime(qStart, -30), quietEnd: qEnd })} onPlus={() => update({ quietStart: shiftTime(qStart, 30), quietEnd: qEnd })} />
              <Stepper label="To" value={formatHHmm(qEnd)} onMinus={() => update({ quietEnd: shiftTime(qEnd, -30), quietStart: qStart })} onPlus={() => update({ quietEnd: shiftTime(qEnd, 30), quietStart: qStart })} />
            </>
          )}
        </Card>
        <Text style={[type.small, { textAlign: 'center' }]}>Changes save automatically</Text>
      </ScrollView>
    </Screen>
  );
}
