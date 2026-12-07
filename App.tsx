import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  ALERT_OPTIONS,
  APP_TITLE,
  DEFAULT_ALERTS,
  UpcomingAlert,
  alertLabel,
  cancelLeaveAlerts,
  configureNotifications,
  ensurePermissions,
  getActivePlan,
  nextOccurrence,
  scheduleLeaveAlerts,
} from './src/schedule';

configureNotifications();

const formatClock = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function defaultPick(): Date {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
  return d;
}

export default function App() {
  const [picked, setPicked] = useState<Date>(defaultPick);
  const [alerts, setAlerts] = useState<number[]>(DEFAULT_ALERTS);
  const [activeLeaveAt, setActiveLeaveAt] = useState<Date | null>(null);
  const [upcoming, setUpcoming] = useState<UpcomingAlert[]>([]);
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(async () => {
    const plan = await getActivePlan();
    setActiveLeaveAt(plan?.leaveAt ?? null);
    setUpcoming(plan?.upcoming ?? []);
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    if (!activeLeaveAt) return;
    const id = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= activeLeaveAt.getTime()) setActiveLeaveAt(null);
    }, 1000);
    return () => clearInterval(id);
  }, [activeLeaveAt]);

  const onPick = (event: DateTimePickerEvent, date?: Date) => {
    setShowAndroidPicker(false);
    if (event.type === 'set' && date) setPicked(date);
  };

  const toggleAlert = (m: number) =>
    setAlerts((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));

  const start = async () => {
    if (alerts.length === 0) return Alert.alert('No alerts selected', 'Choose at least one alert.');
    if (!(await ensurePermissions())) {
      return Alert.alert('Notifications are off', 'Allow notifications for Leave Timer in Settings.');
    }
    const leaveAt = nextOccurrence(picked);
    const count = await scheduleLeaveAlerts(leaveAt, alerts);
    if (count === 0) {
      return Alert.alert('Too late for those alerts', 'Every selected alert time has already passed.');
    }
    setNow(Date.now());
    await refresh();
  };

  const stop = async () => {
    await cancelLeaveAlerts();
    await refresh();
  };

  const pending = upcoming.filter((a) => a.fireAt.getTime() > now);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Text style={styles.title}>{APP_TITLE}</Text>

      {activeLeaveAt ? (
        <View style={styles.center}>
          <Text style={styles.label}>Leaving at {formatClock(activeLeaveAt)}</Text>
          <Text style={styles.countdown}>{formatRemaining(activeLeaveAt.getTime() - now)}</Text>
          <Text style={styles.hint}>Alerts are scheduled. You can close the app.</Text>
          <View style={styles.list}>
            <Text style={styles.listHeading}>Upcoming alerts</Text>
            {pending.map((a) => (
              <View key={a.id} style={styles.row}>
                <Text style={styles.rowTime}>{formatClock(a.fireAt)}</Text>
                <Text style={styles.rowLabel}>{alertLabel(a.minutesLeft)}</Text>
              </View>
            ))}
          </View>
          <Pressable style={[styles.button, styles.stop]} onPress={stop}>
            <Text style={styles.buttonText}>Cancel</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.center}>
          <Text style={styles.label}>I need to leave at</Text>
          {Platform.OS === 'ios' ? (
            <DateTimePicker value={picked} mode="time" display="spinner" onChange={onPick} themeVariant="dark" />
          ) : (
            <Pressable onPress={() => setShowAndroidPicker(true)}>
              <Text style={styles.countdown}>{formatClock(picked)}</Text>
            </Pressable>
          )}
          {showAndroidPicker && <DateTimePicker value={picked} mode="time" onChange={onPick} />}

          <Text style={[styles.label, styles.gap]}>Remind me</Text>
          <View style={styles.chips}>
            {ALERT_OPTIONS.map((m) => {
              const on = alerts.includes(m);
              return (
                <Pressable key={m} onPress={() => toggleAlert(m)} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{m === 0 ? 'At time' : `${m}m`}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable style={styles.button} onPress={start}>
            <Text style={styles.buttonText}>Start</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingTop: 80, paddingHorizontal: 24 },
  title: { color: '#f8fafc', fontSize: 28, fontWeight: '700', textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  label: { color: '#cbd5e1', fontSize: 18 },
  gap: { marginTop: 16 },
  countdown: { color: '#f8fafc', fontSize: 64, fontWeight: '200', fontVariant: ['tabular-nums'] },
  hint: { color: '#94a3b8', fontSize: 14, textAlign: 'center' },
  list: { width: '100%', marginTop: 12, borderTopWidth: 1, borderTopColor: '#1e293b', paddingTop: 12 },
  listHeading: { color: '#94a3b8', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  rowTime: { color: '#f8fafc', fontSize: 18, fontVariant: ['tabular-nums'] },
  rowLabel: { color: '#38bdf8', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#475569', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  chipText: { color: '#cbd5e1', fontSize: 15 },
  chipTextOn: { color: '#0f172a', fontWeight: '600' },
  button: { marginTop: 24, backgroundColor: '#38bdf8', borderRadius: 12, paddingVertical: 16, width: '100%', alignItems: 'center' },
  stop: { backgroundColor: '#f87171' },
  buttonText: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
});
