import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { StatusBar } from 'expo-status-bar';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  ALERT_OPTIONS,
  APP_TITLE,
  DEFAULT_ALERTS,
  DEFAULT_VOICE,
  UpcomingAlert,
  VOICES,
  VoiceId,
  alertLabel,
  cancelLeaveAlerts,
  countdownBar,
  configureNotifications,
  ensurePermissions,
  getActivePlan,
  nextOccurrence,
  scheduleLeaveAlerts,
} from './src/schedule';
import { loadVoice, playSample, saveVoice } from './src/voicePreference';

configureNotifications();

/** Departure Board brand. */
const C = {
  navy: '#0F172A',
  panel: '#1E293B',
  rule: '#334155',
  amber: '#F5A524',
  white: '#F8FAFC',
  muted: '#94A3B8',
  red: '#EF4444',
  redZone: 'rgba(239,68,68,0.35)',
};
const F = {
  mono: 'JetBrainsMono_700Bold',
  monoMed: 'JetBrainsMono_500Medium',
  text: 'Inter_400Regular',
  semi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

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
  const [voice, setVoice] = useState<VoiceId>(DEFAULT_VOICE);
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold, JetBrainsMono_500Medium, JetBrainsMono_700Bold });
  const [activeLeaveAt, setActiveLeaveAt] = useState<Date | null>(null);
  const [setAt, setSetAt] = useState(0);
  const [planAlertMins, setPlanAlertMins] = useState<number[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingAlert[]>([]);
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(async () => {
    const plan = await getActivePlan();
    setActiveLeaveAt(plan?.leaveAt ?? null);
    setSetAt(plan?.setAt ?? 0);
    setPlanAlertMins(plan?.alerts ?? []);
    setUpcoming(plan?.upcoming ?? []);
  }, []);

  useEffect(() => {
    loadVoice().then(setVoice);
  }, []);

  const chooseVoice = (id: VoiceId) => {
    setVoice(id);
    saveVoice(id);
    playSample(id).catch(() => undefined);
  };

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
    if (!(await ensurePermissions(voice))) {
      return Alert.alert('Notifications are off', `Allow notifications for ${APP_TITLE} in Settings.`);
    }
    const leaveAt = nextOccurrence(picked);
    const count = await scheduleLeaveAlerts(leaveAt, alerts, voice);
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

  if (!fontsLoaded) return <View style={styles.container} />;

  const bar = activeLeaveAt ? countdownBar(setAt, activeLeaveAt.getTime(), planAlertMins, now) : null;
  const finalTick = bar?.ticks.find((t) => t.final);
  const redMins = finalTick ? finalTick.minutesLeft : 0;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Text style={styles.title}>{APP_TITLE}</Text>

      {activeLeaveAt && bar ? (
        <View style={styles.board}>
          <Text style={styles.kicker}>Next departure</Text>
          <Text style={styles.leaving}>
            Leaving at <Text style={styles.leavingTime}>{formatClock(activeLeaveAt)}</Text>
          </Text>

          <SplitFlap text={formatRemaining(activeLeaveAt.getTime() - now)} />
          <Text style={styles.units}>{activeLeaveAt.getTime() - now >= 3_600_000 ? 'hours : minutes : seconds' : 'minutes : seconds'}</Text>

          <CountdownBar
            progress={bar.progress}
            ticks={bar.ticks}
            redFrom={bar.redFrom}
            finalLabel={finalTick ? formatClock(new Date(activeLeaveAt.getTime() - finalTick.minutesLeft * 60_000)) : null}
          />

          <View style={styles.table}>
            <View style={styles.thead}>
              <Text style={[styles.th, styles.colTime]}>Time</Text>
              <Text style={[styles.th, styles.colAlert]}>Alert</Text>
            </View>
            {pending.map((a) => {
              const red = a.minutesLeft <= redMins;
              const status = a.minutesLeft === 0 ? 'Depart' : a.minutesLeft === redMins ? 'Final call' : 'Due';
              return (
                <View key={a.id} style={styles.tr}>
                  <Text style={[styles.tdTime, styles.colTime, red && styles.red]}>{formatClock(a.fireAt)}</Text>
                  <Text style={[styles.td, styles.colAlert, red && styles.red]}>{alertLabel(a.minutesLeft)}</Text>
                  <Text style={[styles.td, styles.colStatus, red && styles.red]}>{status}</Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.hint}>Alerts are scheduled. You can close the app.</Text>

          <Pressable style={({ pressed }) => [styles.cancel, pressed && styles.cancelPressed]} onPress={stop}>
            <Text style={styles.cancelText}>Cancel departure</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.center}>
          <Text style={styles.label}>I need to leave at</Text>
          {Platform.OS === 'ios' ? (
            <DateTimePicker value={picked} mode="time" display="spinner" onChange={onPick} themeVariant="dark" textColor={C.white} />
          ) : (
            <Pressable onPress={() => setShowAndroidPicker(true)}>
              <SplitFlap text={formatClock(picked)} />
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

          <Text style={[styles.label, styles.gap]}>Voice</Text>
          <View style={styles.chips}>
            {VOICES.map((v) => {
              const on = v.id === voice;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => chooseVoice(v.id)}
                  style={[styles.chip, on && styles.chipOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityHint="Selects this voice and plays a sample"
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{v.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>Tap a voice to hear it.</Text>

          <Pressable style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]} onPress={start}>
            <Text style={styles.buttonText}>Start</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** Countdown digits as split-flap tiles. */
function SplitFlap({ text }: { text: string }) {
  const narrow = text.replace(/\D/g, '').length > 4;
  return (
    <View style={styles.flap} accessible accessibilityLabel={text}>
      {text.split('').map((ch, i) =>
        /\d/.test(ch) ? (
          <View key={i} style={[styles.tile, narrow && styles.tileNarrow]}>
            <Text style={styles.tileText}>{ch}</Text>
            <View style={styles.tileSplit} />
          </View>
        ) : (
          <Text key={i} style={ch === ':' ? styles.flapSep : styles.flapSuffix}>{ch.trim() ? ch : ' '}</Text>
        ),
      )}
    </View>
  );
}

const SEGMENTS = 24;
const LABEL_W = 52;

/** Segmented progress bar from start to leave time. Ticks mark alerts; only the final (red) one is labelled. */
function CountdownBar({
  progress,
  ticks,
  redFrom,
  finalLabel,
}: {
  progress: number;
  ticks: { minutesLeft: number; at: number; final: boolean }[];
  redFrom: number;
  finalLabel: string | null;
}) {
  const [w, setW] = useState(0);
  const filled = Math.floor(progress * SEGMENTS);
  const final = ticks.find((t) => t.final);
  const labelLeft = final ? Math.min(Math.max(final.at * w - LABEL_W / 2, 0), w - LABEL_W) : 0;
  return (
    <View style={styles.barWrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
        <View style={[styles.redZone, { left: `${redFrom * 100}%` }]} />
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <View key={i} style={[styles.seg, i < filled && styles.segOn]} />
        ))}
        {ticks.map((t) => (
          <View key={t.minutesLeft} style={[styles.tick, t.final && styles.tickFinal, { left: `${t.at * 100}%` }]} />
        ))}
      </View>
      <View style={styles.barLabels}>
        {final && finalLabel && w > 0 ? <Text style={[styles.barLabel, { left: labelLeft }]}>{finalLabel}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.navy, paddingTop: 72, paddingHorizontal: 24, paddingBottom: 32 },
  title: { color: C.white, fontFamily: F.bold, fontSize: 24, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  board: { flex: 1, paddingTop: 24 },
  kicker: { color: C.muted, fontFamily: F.text, fontSize: 14 },
  leaving: { color: C.white, fontFamily: F.bold, fontSize: 24, marginTop: 4 },
  leavingTime: { color: C.amber, fontFamily: F.mono },
  label: { color: C.muted, fontFamily: F.text, fontSize: 17 },
  gap: { marginTop: 16 },
  units: { color: C.muted, fontFamily: F.text, fontSize: 13, textAlign: 'center', marginBottom: 14 },
  flap: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 20, marginBottom: 6 },
  tile: { width: 52, height: 72, backgroundColor: C.panel, borderRadius: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileNarrow: { width: 42 },
  tileText: { color: C.amber, fontFamily: F.mono, fontSize: 48, includeFontPadding: false },
  tileSplit: { position: 'absolute', left: 0, right: 0, top: 35, height: 2, backgroundColor: C.navy },
  flapSuffix: { color: C.amber, fontFamily: F.mono, fontSize: 18, alignSelf: 'flex-end' },
  flapSep: { color: C.amber, fontFamily: F.mono, fontSize: 40, marginHorizontal: 1 },
  barWrap: { marginBottom: 12 },
  track: { height: 12, backgroundColor: C.panel, flexDirection: 'row', gap: 2 },
  seg: { flex: 1 },
  segOn: { backgroundColor: C.amber },
  redZone: { position: 'absolute', top: 0, bottom: 0, right: 0, backgroundColor: C.redZone },
  tick: { position: 'absolute', top: -4, bottom: -4, width: 2, marginLeft: -1, backgroundColor: C.white, opacity: 0.7 },
  tickFinal: { backgroundColor: C.red, opacity: 1 },
  barLabels: { height: 20, marginTop: 6 },
  barLabel: { position: 'absolute', top: 0, width: LABEL_W, textAlign: 'center', color: C.red, fontFamily: F.monoMed, fontSize: 13 },
  table: { marginTop: 4 },
  thead: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.rule, paddingBottom: 6 },
  th: { color: C.muted, fontFamily: F.text, fontSize: 13 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.panel },
  colTime: { width: 64 },
  colAlert: { flex: 1 },
  colStatus: { textAlign: 'right' },
  tdTime: { color: C.amber, fontFamily: F.monoMed, fontSize: 15 },
  td: { color: C.white, fontFamily: F.text, fontSize: 15 },
  red: { color: C.red },
  hint: { color: C.muted, fontFamily: F.text, fontSize: 13, marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: { borderWidth: 1, borderColor: C.rule, paddingVertical: 10, paddingHorizontal: 14, minWidth: 44, alignItems: 'center' },
  chipOn: { backgroundColor: C.amber, borderColor: C.amber },
  chipText: { color: C.white, fontFamily: F.monoMed, fontSize: 15 },
  chipTextOn: { color: C.navy },
  button: { marginTop: 24, backgroundColor: C.amber, paddingVertical: 16, width: '100%', alignItems: 'center' },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: C.navy, fontFamily: F.bold, fontSize: 18 },
  cancel: { marginTop: 'auto', borderWidth: 1.5, borderColor: C.red, paddingVertical: 16, alignItems: 'center' },
  cancelPressed: { backgroundColor: C.redZone },
  cancelText: { color: C.red, fontFamily: F.semi, fontSize: 16 },
});
