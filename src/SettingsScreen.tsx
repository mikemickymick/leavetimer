import { ReactNode, useEffect, useState } from 'react';
import { Alert, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { VOICES, VoiceId } from './voices';
import { C, F } from './theme';
import { stopSample } from './voicePreference';
import { describeAlertChannel, sendTestAlert } from './schedule';

type Props = {
  visible: boolean;
  onClose: () => void;
  voice: VoiceId;
  onChooseVoice: (id: VoiceId) => void;
};

/** Full-screen settings. Add new settings as further <Section>s. */
export function SettingsScreen({ visible, onClose, voice, onChooseVoice }: Props) {
  // Cut off any voice sample when the screen closes (Done, Android back, unmount) or the app is backgrounded.
  useEffect(() => {
    if (!visible) {
      stopSample();
      return;
    }
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && stopSample());
    return () => {
      sub.remove();
      stopSample();
    };
  }, [visible]);

  const [channelInfo, setChannelInfo] = useState<string | null>(null);
  useEffect(() => {
    if (visible) describeAlertChannel(voice).then(setChannelInfo);
  }, [visible, voice]);

  const test = async () => {
    stopSample();
    const ok = await sendTestAlert(voice);
    describeAlertChannel(voice).then(setChannelInfo);
    Alert.alert(
      ok ? 'Test alert in 5 seconds' : 'Notifications are off',
      ok ? 'Lock your phone now to hear it as a real alert would sound.' : 'Allow notifications for this app in your phone settings.',
    );
  };

  const close = () => {
    stopSample();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.heading}>Settings</Text>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
            <Text style={styles.done}>Done</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <Section title="Alert voice">
            {VOICES.map((v) => {
              const on = v.id === voice;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => onChooseVoice(v.id)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityHint="Selects this voice and plays a sample"
                >
                  <Text style={[styles.rowText, on && styles.rowTextOn]}>{v.name}</Text>
                  <View style={[styles.radio, on && styles.radioOn]} />
                </Pressable>
              );
            })}
          </Section>

          <Section title="Check sound" footer={channelInfo ?? undefined}>
            <Pressable onPress={test} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]} accessibilityRole="button">
              <Text style={styles.rowText}>Send a test alert</Text>
              <Text style={styles.rowHint}>5 sec</Text>
            </Pressable>
          </Section>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.group}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.navy, paddingTop: 64 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: C.rule },
  heading: { color: C.white, fontFamily: F.bold, fontSize: 24 },
  done: { color: C.amber, fontFamily: F.semi, fontSize: 17 },
  body: { padding: 24 },
  section: { marginBottom: 32 },
  sectionTitle: { color: C.muted, fontFamily: F.text, fontSize: 13, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  group: { backgroundColor: C.panel },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: C.navy },
  rowPressed: { opacity: 0.7 },
  rowText: { color: C.white, fontFamily: F.text, fontSize: 16 },
  rowTextOn: { color: C.amber, fontFamily: F.semi },
  rowHint: { color: C.muted, fontFamily: F.monoMed, fontSize: 14 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: C.rule },
  radioOn: { borderColor: C.amber, backgroundColor: C.amber },
  footer: { color: C.muted, fontFamily: F.text, fontSize: 13, marginTop: 8 },
});
