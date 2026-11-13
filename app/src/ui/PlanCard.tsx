import { useState } from 'react';
import { Linking } from 'react-native';
import { accountApi, ApiError } from '../lib/accountApi';
import { usePlan } from '../lib/plan';
import { useAccount } from '../sync';
import { Body, Btn, Card, Heading, Muted } from './components';

const NAMES = { free: 'Free', pro: 'Pro', athlete: 'Athlete' } as const;

export function PlanCard() {
  const plan = usePlan();
  const token = useAccount((s) => s.token);
  const refreshPlan = useAccount((s) => s.refreshPlan);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(fn: (t: string) => Promise<{ url: string }>) {
    if (!token) return;
    setBusy(true);
    setMsg(null);
    try {
      await Linking.openURL((await fn(token)).url);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Could not open billing. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Heading>Plan</Heading>
      <Body>{`You are on the ${NAMES[plan]} plan.`}</Body>
      {!token ? <Muted>Create an account to upgrade.</Muted> : null}
      {token && plan === 'free' ? (
        <>
          <Muted>Pro adds every vitamin and mineral, training file import and AI reports. Athlete adds training-aware targets.</Muted>
          <Btn label="Upgrade to Pro" onPress={() => go((t) => accountApi.checkout(t, 'pro'))} disabled={busy} />
          <Btn label="Upgrade to Athlete" variant="secondary" onPress={() => go((t) => accountApi.checkout(t, 'athlete'))} disabled={busy} />
        </>
      ) : null}
      {token && plan !== 'free' ? <Btn label="Manage billing" variant="secondary" onPress={() => go(accountApi.portal)} disabled={busy} /> : null}
      {token ? <Btn label="Refresh my plan" variant="secondary" onPress={() => { void refreshPlan(); setMsg('Plan refreshed.'); }} /> : null}
      <Muted>Subscriptions are managed on the web for now. Phone store purchases are not available yet.</Muted>
      {msg ? <Muted>{msg}</Muted> : null}
    </Card>
  );
}
