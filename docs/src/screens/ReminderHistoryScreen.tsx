// Screen 4: Reminder History (FR-HN-28..31)
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Card, ErrorNote, Header, Screen } from '../components/ui';
import { HealthApi, LogEntry, SummaryRow } from '../health/api';
import { ALERT_LABEL, AlertType, formatWhen } from '../health/format';
import { colors, radius, spacing, statusStyle, type } from '../theme';

type Filter = 'all' | AlertType;
const FILTERS: Filter[] = ['all', 'eye_rest', 'stretch', 'water', 'sleep'];
const glyph: Record<AlertType, string> = { eye_rest: '◉', stretch: '✦', water: '💧', sleep: '☾' };

export default function ReminderHistoryScreen({ api, onBack }: { api: HealthApi; onBack: () => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [logs, setLogs] = useState<LogEntry[] | null>(null);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([api.getLogs(filter === 'all' ? undefined : filter), api.getSummary()])
      .then(([l, s]) => { setLogs(l); setSummary(s); })
      .catch(() => setError('Could not load your reminder history.'));
  }, [api, filter]);
  useEffect(load, [load]);

  const count = (t: AlertType) => { const r = summary.find(x => x.alertType === t); return r ? `${r.done}/${r.total}` : '0/0'; };

  const header = (
    <>
      <View style={{ backgroundColor: colors.brown, borderRadius: radius.lg, padding: spacing.lg, marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[type.body, { color: colors.onBrown, fontWeight: '700' }]}>This week</Text>
          <Text style={[type.small, { color: colors.babyBlue }]}>reminders done</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.md }}>
          {[[count('eye_rest'), 'Eye-rest'], [count('stretch'), 'Stretch'], [count('water'), 'Water']].map(([n, l]) => (
            <View key={l} style={{ alignItems: 'center' }}>
              <Text style={{ color: colors.onBrown, fontSize: 22, fontWeight: '800' }}>{n}</Text>
              <Text style={[type.small, { color: colors.onBrown }]}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', paddingHorizontal: spacing.lg, marginBottom: spacing.md, flexWrap: 'wrap' }}>
        {FILTERS.map(f => (
          <Pressable key={f} onPress={() => setFilter(f)} accessibilityRole="button" accessibilityState={{ selected: filter === f }}
            style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, marginRight: spacing.sm, marginBottom: spacing.sm,
              backgroundColor: filter === f ? colors.babyBlue : 'transparent', borderWidth: 1, borderColor: filter === f ? colors.babyBlue : colors.brown }}>
            <Text style={[type.small, { color: colors.brown }]}>{f === 'all' ? 'All' : ALERT_LABEL[f]}</Text>
          </Pressable>
        ))}
      </View>
      {error && <ErrorNote message={error} onRetry={load} />}
    </>
  );

  return (
    <Screen>
      <Header title="Reminder history" onBack={onBack} />
      <FlatList
        data={logs ?? []} keyExtractor={l => String(l.id)} ListHeaderComponent={header}
        ListEmptyComponent={logs ? <Text style={[type.small, { textAlign: 'center', padding: spacing.xl }]}>No reminders yet. They appear here after you respond to one.</Text> : null}
        renderItem={({ item }) => {
          const st = statusStyle[item.response ?? 'pending'];
          return (
            <Card style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
              <Text style={{ fontSize: 18, width: 32 }}>{glyph[item.alertType]}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '700' }]}>{ALERT_LABEL[item.alertType]}</Text>
                <Text style={type.small}>{formatWhen(new Date(item.sentAt))}</Text>
              </View>
              <View style={{ borderWidth: 1, borderColor: st.color, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 3 }}>
                <Text style={{ color: st.color, fontSize: 12, fontWeight: '700' }}>{st.label}</Text>
              </View>
            </Card>
          );
        }}
      />
    </Screen>
  );
}
