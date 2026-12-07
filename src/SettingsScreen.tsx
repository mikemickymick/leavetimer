import { ReactNode, useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { VOICES, VoiceId } from './voices';
import { C, F } from './theme';
import { stopSample } from './voicePreference';

type Props = {
  visible: boolean;
  onClose: () => void;
  voice: VoiceId;
  onChooseVoice: (id: VoiceId) => void;
};

/** Full-screen settings. Add new settings as further <Section>s. */
export function SettingsScreen({ visible, onClose, voice, onChooseVoice }: Props) {
  // Cut off any voice sample when the screen closes (Done, Android back, or unmount).
  useEffect(() => {
    if (!visible) stopSample();
    return stopSample;
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.heading}>Settings</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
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
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: C.rule },
  radioOn: { borderColor: C.amber, backgroundColor: C.amber },
  footer: { color: C.muted, fontFamily: F.text, fontSize: 13, marginTop: 8 },
});
