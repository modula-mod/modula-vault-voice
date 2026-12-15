/**
 * Vault Voice — React Native client (iOS / Android / web via
 * react-native-web, one tree). Same surfaces as the declarative product-ui
 * contribution: Record audio, Play recording, Transcribe, Insert
 * transcript, and settings (offer transcription / keep original audio).
 *
 * Audio capture and playback are host capabilities with consent — the
 * host owns the microphone prompt, the bytes and the player on every
 * platform. This client deliberately does NOT use src's
 * BrowserMediaRecorderAdapter (web DOM, not platform-neutral) and never
 * sees a URL, token or native module. No provider means no transcript is
 * fabricated. Bridge gates: client/README.md.
 */
import React, {useState} from 'react';
import {View} from 'react-native';
import {ActionButton, Note, Screen, Section, ToggleRow} from './ui';

export interface VaultVoicePreferences { autoOfferTranscription: boolean; keepOriginalAudio: boolean }
export interface VaultVoiceHost {
  microphone: 'available' | 'denied' | 'unavailable';
  transcriptionProvider: string | null;
  /** Host capture UI; resolves a recording id, or null if the user cancelled. */
  recordAudio(): Promise<string | null>;
  playRecording(recordingId: string): Promise<void>;
  transcribe(recordingId: string): Promise<{text: string}>;
  insertTranscript(text: string): void;
  savePreferences(p: VaultVoicePreferences): Promise<void>;
}

export function VaultVoiceControls({host, recordingId, preferences}: {
  host: VaultVoiceHost; recordingId: string | null; preferences: VaultVoicePreferences;
}) {
  const [current, setCurrent] = useState(recordingId);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const guard = (work: () => Promise<void>) => {
    setBusy(true); setStatus(null);
    void work().catch(() => setStatus('That did not work. Your recordings are unchanged.')).finally(() => setBusy(false));
  };
  return (
    <Section title="Voice">
      {host.microphone === 'denied'
        ? <Note>Microphone permission is required only to record new audio. Existing recordings remain available.</Note> : null}
      {host.microphone === 'unavailable' ? <Note>Audio capture is unavailable on this device.</Note> : null}
      <View style={{gap: 8}}>
        <ActionButton label="Record audio" primary disabled={busy || host.microphone !== 'available'}
          onPress={() => guard(async () => {
            const id = await host.recordAudio();
            if (id) { setCurrent(id); setTranscript(null); if (preferences.autoOfferTranscription) setStatus('Recorded. You can transcribe it below.'); }
          })} />
        <ActionButton label="Play recording" disabled={busy || !current}
          onPress={() => current && guard(() => host.playRecording(current))} />
        <ActionButton label="Transcribe" disabled={busy || !current || !host.transcriptionProvider}
          onPress={() => current && guard(async () => setTranscript((await host.transcribe(current)).text))} />
        <ActionButton label="Insert transcript" disabled={busy || !transcript}
          onPress={() => transcript && host.insertTranscript(transcript)} />
      </View>
      {!host.transcriptionProvider
        ? <Note>No transcription provider is configured. Recordings remain available, and Vault Voice will not fabricate a transcript.</Note> : null}
      {transcript ? <Note>{transcript}</Note> : null}
      {status ? <Note>{status}</Note> : null}
    </Section>
  );
}

export function VaultVoiceSettings({host, initial}: {host: VaultVoiceHost; initial: VaultVoicePreferences}) {
  const [p, setP] = useState(initial);
  const [status, setStatus] = useState<string | null>(null);
  return (
    <Screen title="Vault Voice settings">
      <Section>
        <Note>Microphone access is requested only after you choose Record. The host controls the permission prompt and audio capture.</Note>
        <Note>Microphone: {host.microphone} · Transcription: {host.transcriptionProvider ?? 'no provider configured'}</Note>
        <ToggleRow label="Offer transcription after recording" value={p.autoOfferTranscription}
          onChange={autoOfferTranscription => setP({...p, autoOfferTranscription})} />
        <ToggleRow label="Keep original audio after transcription" value={p.keepOriginalAudio}
          onChange={keepOriginalAudio => setP({...p, keepOriginalAudio})} />
        <ActionButton label="Save Voice preferences" primary onPress={() => {
          void host.savePreferences(p).then(() => setStatus('Saved.'))
            .catch(() => setStatus('Vault Voice settings are unavailable. Nothing was changed.'));
        }} />
        {status ? <Note>{status}</Note> : null}
      </Section>
    </Screen>
  );
}
