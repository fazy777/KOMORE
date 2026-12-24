import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {OfflineFeatures} from '../../services/offlineFeatures';
import {NativeBlocking} from '../../services/nativeBlocking';
import {StorageService} from '../../storage/asyncStorageService';

type Mode = 'focus' | 'shortBreak' | 'longBreak';
type SavedSession = {
  mode: Mode;
  task: string;
  remainingSeconds: number;
  endsAt: number | null;
  running: boolean;
  cycle: number;
  savedModes?: Partial<Record<Mode, number>>;
};

const defaults: Record<Mode, number> = {focus: 25, shortBreak: 5, longBreak: 15};
const labels: Record<Mode, string> = {focus: 'Focus', shortBreak: 'Short break', longBreak: 'Long break'};
const SESSION_KEY = 'komore.focus.session';
const format = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

export const FocusScreen: React.FC = () => {
  const [task, setTask] = useState('Deep work');
  const [durations, setDurations] = useState(defaults);
  const [mode, setMode] = useState<Mode>('focus');
  const [seconds, setSeconds] = useState(defaults.focus * 60);
  const [running, setRunning] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [savedModes, setSavedModes] = useState<Partial<Record<Mode, number>>>({});
  const [cycle, setCycle] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [ready, setReady] = useState(false);
  const completionHandled = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  const selectMode = useCallback((next: Mode) => {
    if (next === mode) return;
    completionHandled.current = false;
    const currentRemaining = running && endAt
      ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
      : seconds;
    const nextRemaining = savedModes[next] ?? durations[next] * 60;
    setSavedModes({...savedModes, [mode]: currentRemaining});
    setMode(next);
    setSeconds(nextRemaining);
    setEndAt(null);
    setRunning(false);
  }, [durations, endAt, mode, running, savedModes, seconds]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      StorageService.getItem<any>('komore.focus.settings'),
      OfflineFeatures.sessions(),
      StorageService.getItem<SavedSession>(SESSION_KEY),
    ]).then(([settings, sessions, saved]) => {
      if (!alive) return;
      const nextDurations = settings?.durations ? {...defaults, ...settings.durations} : defaults;
      setDurations(nextDurations);
      setHistory(sessions);
      if (saved) {
        setTask(saved.task || 'Deep work');
        setMode(saved.mode || 'focus');
        setCycle(saved.cycle || 0);
        setSavedModes(saved.savedModes || {});
        if (saved.running && saved.endsAt) {
          const left = Math.max(0, Math.ceil((saved.endsAt - Date.now()) / 1000));
          setSeconds(left);
          setRunning(left > 0);
          setEndAt(left > 0 ? saved.endsAt : null);
        } else {
          setSeconds(saved.remainingSeconds ?? nextDurations[saved.mode || 'focus'] * 60);
          setRunning(false);
          setEndAt(null);
        }
      } else {
        setSeconds(nextDurations.focus * 60);
      }
      setReady(true);
    }).catch(() => {
      if (alive) {
        setReady(true);
        Alert.alert('Could not load focus data', 'Your saved local focus data could not be read.');
      }
    });
    return () => { alive = false; };
  }, []);

  // Use a wall-clock deadline, not only an interval, so leaving the screen or backgrounding the app doesn't reset the timer.
  useEffect(() => {
    if (!ready || !running || !endAt) return;
    const update = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setSeconds(left);
      if (left === 0) setRunning(false);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [ready, running, endAt]);

  useEffect(() => {
    if (!ready) return;
    const saved: SavedSession = {mode, task, remainingSeconds: seconds, endsAt: endAt, running, cycle, savedModes};
    StorageService.setItem(SESSION_KEY, saved).catch(() => undefined);
  }, [ready, mode, task, seconds, endAt, running, cycle, savedModes]);

  // Do not disable on component unmount: navigation away should not end a running focus session.
  // The Android service also receives the deadline and turns itself off if the app process is stopped.
  useEffect(() => {
    if (!ready) return;
    NativeBlocking.syncFocusBlocking(running && mode === 'focus', running && mode === 'focus' ? endAt || 0 : 0)
      .catch(() => undefined);
  }, [ready, running, mode, endAt]);

  useEffect(() => {
    if (!running) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {toValue: 1.035, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: true}),
      Animated.timing(pulse, {toValue: 1, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: true}),
    ]));
    animation.start();
    return () => animation.stop();
  }, [running, pulse]);

  useEffect(() => {
    if (!ready || seconds !== 0 || completionHandled.current) return;
    completionHandled.current = true;
    setEndAt(null);
    if (mode === 'focus') {
      OfflineFeatures.addSession(task, durations.focus)
        .then(() => OfflineFeatures.sessions())
        .then(setHistory)
        .catch(() => Alert.alert('Session saved with a problem', 'The completed round could not be added to local history.'));
      const nextCycle = cycle + 1;
      setCycle(nextCycle);
      const nextMode: Mode = nextCycle % 4 === 0 ? 'longBreak' : 'shortBreak';
      Alert.alert('Focus complete', `Nice work. Time for a ${labels[nextMode].toLowerCase()}.`, [
        {text: 'Start break', onPress: () => selectMode(nextMode)},
        {text: 'Later', style: 'cancel'},
      ]);
    } else {
      Alert.alert('Break complete', 'Ready for another focus round?', [
        {text: 'Start focus', onPress: () => selectMode('focus')},
        {text: 'Later', style: 'cancel'},
      ]);
    }
  }, [ready, seconds, mode, cycle, durations.focus, selectMode, task]);

  const saveDurations = (next: Record<Mode, number>) => {
    setDurations(next);
    StorageService.setItem('komore.focus.settings', {durations: next}).catch(() => undefined);
    if (!running) {
      setSeconds(next[mode] * 60);
      setSavedModes({...savedModes, [mode]: next[mode] * 60});
    }
  };

  const toggleTimer = async () => {
    if (running) {
      const left = endAt ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : seconds;
      setSeconds(left);
      setEndAt(null);
      setRunning(false);
      return;
    }
    if (NativeBlocking.available) {
      const rules = await StorageService.getItem<any>('@komore:blocks');
      if (rules?.enabled && !(await NativeBlocking.isEnabled())) {
        Alert.alert(
          'Enable Android focus blocking',
          'The focus timer will run, but selected apps cannot be blocked until Komore Focus Blocking is enabled in Android Accessibility settings.',
          [
            {text: 'Start without blocking', style: 'cancel'},
            {text: 'Open settings', onPress: () => { NativeBlocking.openSettings().catch(() => undefined); }},
          ],
        );
      }
    }
    if (seconds === 0) {
      completionHandled.current = false;
      setSeconds(durations[mode] * 60);
    }
    const startSeconds = seconds === 0 ? durations[mode] * 60 : seconds;
    setEndAt(Date.now() + startSeconds * 1000);
    setRunning(true);
  };

  const reset = () => {
    completionHandled.current = false;
    setRunning(false);
    setEndAt(null);
    setSeconds(durations[mode] * 60);
    setSavedModes({...savedModes, [mode]: durations[mode] * 60});
  };
  const progress = Math.min(100, Math.max(0, (1 - seconds / (durations[mode] * 60)) * 100));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>POMODORO FOCUS</Text>
      <Text style={styles.title}>Protect your attention.</Text>
      <TextInput
        style={styles.input}
        value={task}
        onChangeText={setTask}
        placeholder="What are you focusing on?"
        placeholderTextColor="#6B786B"
        accessibilityLabel="Focus task"
      />
      <View style={styles.modes}>
        {(['focus', 'shortBreak', 'longBreak'] as Mode[]).map(item => (
          <TouchableOpacity key={item} onPress={() => selectMode(item)} style={[styles.mode, mode === item && styles.selected]}>
            <Text style={[styles.modeText, mode === item && styles.selectedText]}>{labels[item]}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Animated.View style={[styles.timer, {transform: [{scale: pulse}]}]}>
        <Text style={styles.clock}>{format(seconds)}</Text>
        <Text style={styles.sub}>{running ? 'Stay with this one thing.' : `${labels[mode]} · Round ${cycle + 1}`}</Text>
      </Animated.View>
      <View style={styles.progressHeader}>
        <Text style={styles.section}>SESSION PROGRESS</Text>
        <Text style={styles.progressPercent}>{Math.floor(progress)}%</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, {width: `${progress}%`}]} />
      </View>
      <View style={styles.controls}>
        <TouchableOpacity style={styles.primary} onPress={toggleTimer}>
          <Text style={styles.primaryText}>{running ? 'Pause' : seconds === durations[mode] * 60 ? 'Start focus' : seconds === 0 ? 'Restart' : 'Resume'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondary} onPress={reset}>
          <Text style={styles.secondaryText}>Reset</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.section}>POMODORO LENGTHS (MINUTES)</Text>
      <View style={styles.durationRow}>
        {(['focus', 'shortBreak', 'longBreak'] as Mode[]).map(item => (
          <View key={item} style={styles.durationCell}>
            <Text style={styles.durationLabel}>{labels[item]}</Text>
            <TextInput
              style={styles.smallInput}
              keyboardType="number-pad"
              value={String(durations[item])}
              onChangeText={value => saveDurations({...durations, [item]: Math.min(120, Math.max(1, Number(value) || 1))})}
              accessibilityLabel={`${labels[item]} minutes`}
            />
          </View>
        ))}
      </View>
      <Text style={styles.section}>COMPLETED FOCUS ROUNDS · {history.length}</Text>
      {history.length === 0 ? (
        <Text style={styles.empty}>Your finished focus rounds will appear here.</Text>
      ) : history.slice(0, 8).map(item => (
        <View style={styles.history} key={item.id}>
          <Text style={styles.historyTitle}>{item.task}</Text>
          <Text style={styles.sub}>{item.minutes} min · {new Date(item.completedAt).toLocaleDateString()}</Text>
        </View>
      ))}
      <Text style={styles.note}>A running session continues if you leave this screen. App blocking requires Android Accessibility permission and selected apps.</Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F7F5EE'},
  content: {padding: 22, paddingBottom: 36},
  eyebrow: {color: '#588157', fontWeight: '800', letterSpacing: 1},
  title: {color: '#28422B', fontSize: 27, fontWeight: '800', marginVertical: 11},
  input: {backgroundColor: '#FFFFFF', color: '#28422B', borderRadius: 12, borderWidth: 1, borderColor: '#E5E2D8', padding: 14, marginVertical: 8},
  modes: {flexDirection: 'row', gap: 8, marginTop: 14},
  mode: {flex: 1, padding: 11, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E2D8', alignItems: 'center'},
  selected: {backgroundColor: '#E8EFE4', borderColor: '#D7E1D2'},
  modeText: {fontSize: 12, color: '#647363', fontWeight: '700'},
  selectedText: {color: '#28422B'},
  timer: {alignItems: 'center', justifyContent: 'center', alignSelf: 'center', width: 228, height: 228, borderRadius: 114, backgroundColor: '#E8EFE4', borderWidth: 1, borderColor: '#D7E1D2', marginVertical: 22},
  clock: {color: '#28422B', fontSize: 62, fontWeight: '800'},
  sub: {color: '#647363', marginTop: 6},
  progressHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4},
  progressPercent: {color: '#805A14', fontSize: 12, fontWeight: '800'},
  progressTrack: {height: 8, backgroundColor: '#F2C14E', borderRadius: 6, overflow: 'hidden', marginBottom: 16},
  progressFill: {height: '100%', backgroundColor: '#588157', borderRadius: 6},
  controls: {flexDirection: 'row', gap: 10},
  primary: {flex: 1, backgroundColor: '#588157', padding: 16, borderRadius: 11, alignItems: 'center'},
  primaryText: {color: '#FFFFFF', fontWeight: '800'},
  secondary: {padding: 16, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D7D8CC', alignItems: 'center'},
  secondaryText: {color: '#28422B', fontWeight: '700'},
  section: {fontSize: 11, color: '#647363', fontWeight: '800', letterSpacing: 1, marginTop: 24, marginBottom: 8},
  durationRow: {flexDirection: 'row', gap: 8},
  durationCell: {flex: 1},
  durationLabel: {fontSize: 11, color: '#647363'},
  smallInput: {backgroundColor: '#FFFFFF', color: '#28422B', borderWidth: 1, borderColor: '#E5E2D8', padding: 10, borderRadius: 9, marginTop: 4, textAlign: 'center'},
  empty: {color: '#6B786B', padding: 13, backgroundColor: '#FFFFFF', borderRadius: 10},
  history: {padding: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E2D8', borderRadius: 10, marginVertical: 4},
  historyTitle: {color: '#28422B', fontWeight: '700'},
  note: {color: '#647363', lineHeight: 19, marginTop: 18},
});
