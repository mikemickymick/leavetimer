# It's Time To Go!

Set the time you need to leave. The app schedules local notifications ("You have 10 mins left") at the intervals you pick. Alerts are scheduled with the OS when you press Start, so they fire with the app closed. No backend, no accounts.

## Structure

| File | Purpose |
|---|---|
| `App.tsx` | Single screen: time picker, interval chips, live countdown, cancel. |
| `src/plan.ts` | Pure logic: next occurrence of the picked time, which alerts to fire, message text. |
| `src/schedule.ts` | expo-notifications wrapper: permissions, Android channel, schedule/cancel, recover active plan. |
| `app.json` | App config. Android declares `SCHEDULE_EXACT_ALARM` so alerts are not deferred by battery saving. |
| `assets/sounds/` | Voice packs: `<voice>_<mins>.wav`, 3 voices x 6 intervals. Lines live in `src/voices.ts`; regenerate with `scripts/generate-voices.py` (Kokoro TTS + ffmpeg). |
| `src/voices.ts` | Voice packs: names, TTS settings, and the line each voice says per interval. |
| `src/voicePreference.ts` | Saves the chosen voice and plays a sample when you tap it. |
| `eas.json` | EAS build profiles. `preview` produces an installable Android APK. |

Design notes:
- State lives in the OS notification schedule; on launch the app reads it back. No storage library needed.
- A time earlier than now is treated as tomorrow.
- Android uses `delivery: 'alarmClock'` for exact timing (an alarm icon shows in the status bar until the last alert).

## 1. Run it locally (Windows is fine)

Requires Node 20+.

```bash
npm install
npx tsc --noEmit
npx expo start
```

Install **Expo Go** on your iPhone and scan the QR code with the Camera app. Phone and PC must be on the same Wi-Fi (or use `npx expo start --tunnel`). Local notifications work in Expo Go, so you can test the full flow on your iPhone for free.

## 2. Android APK for your friend (free)

```bash
npm install -g eas-cli
eas login                     # free Expo account
eas init                      # links the project, writes projectId into app.json
eas build -p android --profile preview
```

EAS builds in the cloud (about 10 to 15 minutes on the free tier) and returns a download link. Send it to your friend; they open it on the phone and allow "install unknown apps". On first Start the app asks for notification permission and opens the "Alarms & reminders" setting; they should allow it.

## 3. iPhone as a real installed app (needs Apple Developer Program, about £79/year)

Expo Go is enough for testing. For a standalone install without a Mac:

```bash
eas device:create                       # registers your iPhone via a link you open on it
eas build -p ios --profile preview      # ad hoc build, signed by EAS using your Apple account
```

Open the resulting link on the iPhone to install. iOS 16+ also needs Developer Mode enabled (Settings > Privacy & Security). TestFlight (`--profile production` then `eas submit -p ios`) is the alternative if you later add more testers.

## Limits to know

- Spoken alerts need a real build (EAS). Expo Go ignores custom sounds and plays the default tone.
- iOS silent switch / Focus mutes notification sounds, spoken clips included. Only Apple-approved Critical Alerts bypass it.
- Android sets a sound per notification channel at creation, so each clip has its own channel (`<voice>-<mins>-v<N>`), created for the chosen voice only. Channels play on the alarm stream (alarm volume, not notification volume). Bump `CHANNEL_VERSION` in `src/schedule.ts` whenever channel settings change.
- Settings > Check sound sends a test alert and, on Android, shows what the phone stored for the channel. `sound custom` means the bundled clip was found; `sound default` means it was not. Users can change or mute each in system settings.

- iOS keeps at most 64 pending local notifications per app. This app uses at most 6.
- If the phone is in Do Not Disturb or a Focus mode, alerts are silenced unless the app is allowed through.
- Changing the phone's time zone after scheduling does not move the alerts.

## Adding or changing a voice

1. Edit `src/voices.ts` (add the id to `VoiceId`, plus its lines and Kokoro voice).
2. Add a sample `require` in `src/voicePreference.ts` and an effect in `FX` in `scripts/generate-voices.py`.
3. `node scripts/dump-voices.ts > /tmp/voices.json && python scripts/generate-voices.py /tmp/voices.json <model-dir> assets/sounds`
4. Add the new files to the `sounds` list in `app.json`, then rebuild with EAS. New sounds need a new build, not just an update.

## Recording your own voice

Any voice can use real recordings instead of TTS.

1. Record each line in `src/voices.ts` for that voice (one file per interval: 60, 30, 15, 10, 5, 0). Phone voice memos are fine. Keep each to 5 seconds or less (the app's rule; iOS's own limit is 30 seconds). The convert command below cuts anything longer, so trim the line rather than rely on that.
2. Convert each recording to the exact file name the app expects, trimming leading silence and levelling the volume:

   ```bash
   ffmpeg -i recording.m4a -af "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-12:TP=-1" -t 5 -ac 1 -ar 44100 -c:a pcm_s16le assets/sounds/prospector_5.wav
   ```

3. Set `recorded: true` on that voice in `src/voices.ts`, so the generator never overwrites your files.
4. If you changed the words, update that voice's `lines` too; they are the notification text.
5. Rebuild with EAS. New sounds need a new build.
