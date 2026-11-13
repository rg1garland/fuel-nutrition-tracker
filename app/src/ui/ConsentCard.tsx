import { useRouter } from 'expo-router';
import { useState } from 'react';
import { can } from '../core/plans';
import { usePlan } from '../lib/plan';
import { useAccount } from '../sync';
import { Btn, Card, Heading, Muted, Toggle } from './components';

export function ConsentCard() {
  const router = useRouter();
  const plan = usePlan();
  const { token, consents, setConsent } = useAccount();
  const [err, setErr] = useState<string | null>(null);
  if (!token) return null;
  const set = (kind: string) => (v: boolean) => {
    setErr(null);
    setConsent(kind, v).catch(() => setErr('Could not save that choice. Try again.'));
  };
  return (
    <Card>
      <Heading>Privacy choices</Heading>
      <Muted>Both are off until you turn them on. Each change is recorded, and you can change your mind any time.</Muted>
      <Toggle label="AI-written daily report" value={consents.ai_report === true} onChange={set('ai_report')} disabled={!can(plan, 'aiReport')} />
      <Muted>{can(plan, 'aiReport') ? 'Sends a summary of your day to Anthropic to write your report. We ask them not to keep it.' : 'Available on Pro and Athlete.'}</Muted>
      <Toggle label="Sync health data from my devices" value={consents.health_data_sync === true} onChange={set('health_data_sync')} />
      <Muted>Applies once device connections are available.</Muted>
      {err ? <Muted>{err}</Muted> : null}
      <Btn label="Read the privacy policy" variant="secondary" onPress={() => router.push('/privacy')} />
    </Card>
  );
}
