import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { readRaw, retryOpen, startFresh } from '../store';
import { Body, Btn, Card, Muted, Screen, Title } from './components';

/** Shown instead of the app when saved data cannot be opened. Nothing is written until the person chooses. */
export function RecoveryScreen({ problem }: { problem: string }) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (work: () => Promise<unknown>, failed: string) => {
    setBusy(true);
    setMessage(null);
    try { await work(); } catch { setMessage(failed); }
    setBusy(false);
  };

  const share = async () => {
    const raw = await readRaw();
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fuel-saved-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } else await Share.share({ title: 'Fuel saved data', message: raw });
  };

  return (
    <View style={{ flex: 1, paddingTop: 48 }}>
      <Screen>
        <Title>Your log could not be opened</Title>
        <Card>
          <Body>Your data is still on this device. Nothing has been deleted or changed.</Body>
          <Muted>{problem}</Muted>
        </Card>
        <Btn label="Try again" disabled={busy} onPress={() => run(async () => { await retryOpen(); setMessage('It still could not be opened.'); }, 'It still could not be opened.')} />
        <Btn label="Save a copy of my data" variant="secondary" disabled={busy} onPress={() => run(share, 'The copy could not be made.')} />
        <Muted>The copy holds everything you logged, so only send it to someone you trust.</Muted>
        {confirming ? (
          <Card>
            <Body>Start with an empty log? The data that could not be opened is kept on this device. If you are signed in, your account&apos;s copy comes back at the next sync.</Body>
            <Btn label="Start with an empty log" variant="danger" disabled={busy} onPress={() => run(startFresh, 'That did not work. Nothing was changed. Try again.')} />
            <Btn label="Cancel" variant="secondary" onPress={() => setConfirming(false)} />
          </Card>
        ) : <Btn label="Start again" variant="secondary" disabled={busy} onPress={() => setConfirming(true)} />}
        {message ? <Muted>{message}</Muted> : null}
      </Screen>
    </View>
  );
}
