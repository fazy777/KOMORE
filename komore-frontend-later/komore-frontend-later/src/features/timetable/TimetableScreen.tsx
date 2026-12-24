import React, { useCallback, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Field } from '../../components/FormControls';
import { colors } from '../../components/theme';
import { addDays, formatDate } from '../../services/timeUtils';
import { classRepository, taskRepository } from '../../storage/scheduleRepositories';
import {Timetable, TimetableEntry} from '../../types/schedule';
import {
  AiScheduleDraft,
  generateAiScheduleDraft,
  generateTimetable,
  getTimetable,
  removeTaskBlock,
  saveAiScheduleDraft,
  updateTaskBlock,
} from './timetableService';

export default function TimetableScreen(): React.JSX.Element {
  const [date, setDate] = useState(formatDate(new Date()));
  const [timetable, setTimetable] = useState<Timetable | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState('');
  const [aiDraft, setAiDraft] = useState<AiScheduleDraft | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);

  const load = useCallback(async (d: string) => {
    const [tt, classes, tasks] = await Promise.all([
      getTimetable(d),
      classRepository.list(),
      taskRepository.list(),
    ]);
    const map: Record<string, string> = {};
    classes.forEach(c => (map[c.id] = c.title));
    tasks.forEach(t => (map[t.id] = t.title));
    setNames(map);
    setTimetable(tt);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(date);
    }, [load, date]),
  );

  const generate = async () => {
    setAiDraft(null);
    setTimetable(await generateTimetable(date));
    await load(date);
  };

  const generateAiDraft = async () => {
    setAiLoading(true);
    setAiDraft(null);
    try {
      setAiDraft(await generateAiScheduleDraft(date));
    } catch (error: any) {
      Alert.alert('Could not create AI draft', error?.message || 'Check that your tasks are saved and try again.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiDraft = async () => {
    if (!aiDraft) return;
    setAiSaving(true);
    try {
      await saveAiScheduleDraft(aiDraft.timetable);
      setAiDraft(null);
      await load(date);
      Alert.alert('Schedule saved', 'Your approved AI draft is now in today’s timetable.');
    } catch (error: any) {
      Alert.alert('Could not save schedule', error?.message || 'Please try again.');
    } finally {
      setAiSaving(false);
    }
  };

  const openEdit = (e: TimetableEntry) => {
    if (e.kind === 'class') {
      Alert.alert('Fixed class', 'Classes cannot be moved. Edit them in My Classes.');
      return;
    }
    setEditing(e);
    setStart(e.startTime);
    setEnd(e.endTime);
    setError('');
  };

  const save = async () => {
    if (!timetable || !editing) {
      return;
    }
    const res = await updateTaskBlock(timetable.id, editing.id, { startTime: start, endTime: end });
    if (res.status === 'saved') {
      setEditing(null);
      await load(date);
    } else if (res.status === 'conflict') {
      setError('That time overlaps another block or a class.');
    } else if (res.status === 'invalid') {
      setError(res.errors.join(' '));
    } else {
      setError('This block no longer exists.');
    }
  };

  const remove = async () => {
    if (!timetable || !editing) {
      return;
    }
    await removeTaskBlock(timetable.id, editing.id);
    setEditing(null);
    await load(date);
  };

  return (
    <View style={styles.flex}>
      <View style={styles.dateBar}>
        <Pressable onPress={() => {setAiDraft(null); setDate(addDays(date, -1));}}>
          <Text style={styles.arrow}>‹</Text>
        </Pressable>
        <Text style={styles.date}>{date}</Text>
        <Pressable onPress={() => {setAiDraft(null); setDate(addDays(date, 1));}}>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {!timetable ? (
          <Text style={styles.empty}>No timetable for this day yet.</Text>
        ) : (
          <>
            {timetable.entries.length === 0 && (
              <Text style={styles.empty}>Nothing planned. Add classes or tasks first.</Text>
            )}
            {timetable.entries.map(e => {
              const fixed = e.kind === 'class';
              return (
                <Pressable
                  key={e.id}
                  onPress={() => openEdit(e)}
                  style={[styles.slot, fixed && styles.slotFixed]}>
                  <Text style={styles.time}>
                    {e.startTime} - {e.endTime}
                  </Text>
                  <Text style={styles.slotTitle}>
                    {fixed ? '🔒 ' : ''}
                    {names[(fixed ? e.classId : e.taskId) ?? ''] ?? 'Unknown'}
                    {e.editedByStudent ? '  (edited)' : ''}
                  </Text>
                </Pressable>
              );
            })}
            {timetable.unplaced.length > 0 && (
              <View style={styles.warn}>
                <Text style={styles.warnTitle}>⚠ Could not fit today:</Text>
                {timetable.unplaced.map(u => (
                  <Text key={u.taskId} style={styles.warnText}>
                    {names[u.taskId] ?? 'Task'} ({u.minutes} min)
                  </Text>
                ))}
              </View>
            )}
          </>
        )}
        <Button
          title={timetable ? 'Regenerate timetable' : 'Generate timetable'}
          variant="primary"
          onPress={generate}
        />
        <Button
          title={aiLoading ? 'Creating AI draft…' : 'Create AI-assisted draft'}
          onPress={() => void generateAiDraft()}
          disabled={aiLoading || aiSaving}
        />
        {aiDraft && <View style={styles.aiCard}>
          <Text style={styles.aiLabel}>AI DRAFT · NOT SAVED YET</Text>
          {!!aiDraft.rationale && <Text style={styles.aiRationale}>{aiDraft.rationale}</Text>}
          {aiDraft.timetable.entries.filter(entry => entry.kind === 'task_block').map(entry => (
            <View style={styles.aiRow} key={entry.id}>
              <Text style={styles.aiTime}>{entry.startTime}–{entry.endTime}</Text>
              <Text style={styles.aiTask}>{names[entry.taskId ?? ''] ?? 'Task'}</Text>
            </View>
          ))}
          {aiDraft.timetable.unplaced.length > 0 && <Text style={styles.aiWarn}>
            {aiDraft.timetable.unplaced.length} task(s) could not be fully placed. Check the list before applying.
          </Text>}
          <Text style={styles.aiFootnote}>Komore checked the suggested blocks for overlaps, task IDs, deadlines, and your available hours. Review before saving. Timetables are currently stored on this device; cloud schedule sync is a separate step.</Text>
          <Button title={aiSaving ? 'Saving…' : 'Approve and apply draft'} variant="primary" onPress={() => void applyAiDraft()} disabled={aiSaving} />
          <Button title="Discard draft" onPress={() => setAiDraft(null)} disabled={aiSaving} />
        </View>}
      </ScrollView>

      <Modal visible={editing !== null} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={styles.dim}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              {editing?.taskId ? names[editing.taskId] ?? 'Task' : 'Task'}
            </Text>
            <Field label="Start (HH:mm)" value={start} onChangeText={setStart} autoCapitalize="none" />
            <Field label="End (HH:mm)" value={end} onChangeText={setEnd} autoCapitalize="none" />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Save Change" variant="primary" onPress={save} />
            <Button title="Remove From Today" variant="danger" onPress={remove} />
            <Button title="Cancel" onPress={() => setEditing(null)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  arrow: { color: colors.accent, fontSize: 30, paddingHorizontal: 10 },
  date: { color: colors.text, fontSize: 16, fontWeight: '700' },
  body: { padding: 16, paddingBottom: 40 },
  empty: { color: colors.muted, textAlign: 'center', marginVertical: 20 },
  slot: {
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  slotFixed: { backgroundColor: colors.cardLocked, borderColor: colors.border },
  time: { color: colors.muted, fontSize: 12 },
  slotTitle: { color: colors.text, fontWeight: '700', marginTop: 2 },
  warn: { borderColor: colors.danger, borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 6 },
  warnTitle: { color: colors.danger, fontWeight: '700', marginBottom: 4 },
  warnText: { color: colors.text, fontSize: 13 },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bg,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
  },
  sheetTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  error: { color: colors.danger, marginBottom: 6 },
  aiCard: {marginTop: 16, padding: 14, backgroundColor: colors.card, borderRadius: 12, borderColor: '#E5A93B', borderWidth: 1},
  aiLabel: {color: '#805A14', fontWeight: '800', fontSize: 10, letterSpacing: 0.8},
  aiRationale: {color: colors.text, fontSize: 13, lineHeight: 19, marginVertical: 9},
  aiRow: {flexDirection: 'row', gap: 12, paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.border},
  aiTime: {color: colors.muted, width: 92, fontSize: 12},
  aiTask: {color: colors.text, flex: 1, fontSize: 13, fontWeight: '700'},
  aiWarn: {color: colors.danger, fontSize: 12, marginTop: 8},
  aiFootnote: {color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 10},
});
