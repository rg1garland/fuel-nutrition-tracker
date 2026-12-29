import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share } from 'react-native';
import { MIN_AGE } from '../core/policy';
import { accountApi, ApiError } from '../lib/accountApi';
import { usePlan } from '../lib/plan';
import { useAccount } from '../sync';
import { Btn, Card, Chip, ChipRow, Field, Heading, Muted, Toggle } from './components';

const message = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong. Try again.');

export function AccountCard() {
  const router = useRouter();
  const plan = usePlan();
  const { ready, token, email: signedInEmail, syncing, lastSynced, error, otherOwner, signIn, signUp, signOut, deleteAccount, syncNow, resolveOwner } = useAccount();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [age, setAge] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePw, setDeletePw] = useState('');

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(message(e));
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <Card><Muted>Loading account…</Muted></Card>;

  if (token && otherOwner) {
    return (
      <Card>
        <Heading>Whose data is this?</Heading>
        <Muted>{`You are signed in as ${signedInEmail ?? ''}, but the food log on this device was made with a different account. Nothing has been synced yet.`}</Muted>
        <Btn label="Remove it and use my account" onPress={() => run(() => resolveOwner('clear'))} disabled={busy} />
        <Muted>Removes the other log, including its grocery list, from this device. Anything already synced stays in the other account.</Muted>
        <Btn label="Add it to my account" variant="secondary" onPress={() => run(() => resolveOwner('merge'))} disabled={busy} />
        <Btn label="Sign out" variant="secondary" onPress={() => run(signOut)} disabled={busy} />
        {msg ? <Muted>{msg}</Muted> : null}
      </Card>
    );
  }

  if (token) {
    return (
      <Card>
        <Heading>Account</Heading>
        <Muted>{`Signed in as ${signedInEmail ?? ''} · ${plan === 'free' ? 'Free plan' : plan === 'pro' ? 'Pro plan' : 'Athlete plan'}`}</Muted>
        <Muted>{syncing ? 'Syncing…' : lastSynced ? `Synced ${new Date(lastSynced).toLocaleTimeString()}` : 'Not synced yet.'}</Muted>
        {error ? <Muted>{error}</Muted> : null}
        <Btn label="Sync now" variant="secondary" onPress={() => void syncNow()} disabled={syncing} />
        <Btn
          label="Export my data"
          variant="secondary"
          onPress={() =>
            run(async () => {
              const data = JSON.stringify(await accountApi.exportAll(token), null, 2);
              if (Platform.OS === 'web') {
                const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
                const a = document.createElement('a');
                a.href = url;
                a.download = 'fuel-export.json';
                a.click();
                URL.revokeObjectURL(url);
                setMsg('Your export was downloaded.');
              } else {
                await Share.share({ message: data, title: 'Fuel export' });
              }
            })
          }
        />
        <Btn label="Sign out" variant="secondary" onPress={() => run(signOut)} />
        {confirmDelete ? (
          <>
            <Muted>This deletes your account, synced data and any subscription. Data on this device stays until you delete it below.</Muted>
            <Field label="Confirm with your password" value={deletePw} onChangeText={setDeletePw} secureTextEntry />
            <Btn label="Permanently delete my account" variant="danger" onPress={() => run(async () => { await deleteAccount(deletePw); setConfirmDelete(false); setDeletePw(''); })} disabled={busy || !deletePw} />
            <Btn label="Cancel" variant="secondary" onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <Btn label="Delete my account" variant="danger" onPress={() => setConfirmDelete(true)} />
        )}
        {msg ? <Muted>{msg}</Muted> : null}
      </Card>
    );
  }

  return (
    <Card>
      <Heading>Account</Heading>
      <Muted>Optional. An account keeps your data in step across your phone and the web.</Muted>
      <ChipRow>
        <Chip label="Sign in" selected={mode === 'in'} onPress={() => { setMode('in'); setMsg(null); }} />
        <Chip label="Create account" selected={mode === 'up'} onPress={() => { setMode('up'); setMsg(null); }} />
      </ChipRow>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      {mode !== 'forgot' ? <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /> : null}
      {mode === 'up' ? (
        <>
          <Muted>At least 10 characters.</Muted>
          <Toggle label={`I am ${MIN_AGE} or older`} value={age} onChange={setAge} />
          <Toggle label="I have read the privacy policy" value={policy} onChange={setPolicy} />
          <Btn label="Read the privacy policy" variant="secondary" onPress={() => router.push('/privacy')} />
        </>
      ) : null}
      {mode === 'forgot' ? (
        <Btn label="Send reset link" onPress={() => run(async () => { await accountApi.forgot(email); setMsg('If an account exists for that email, a reset link is on its way. It works for one hour.'); })} disabled={busy || !email} />
      ) : mode === 'up' ? (
        <Btn label="Create account" onPress={() => run(() => signUp(email, password))} disabled={busy || !email || !password || !age || !policy} />
      ) : (
        <Btn label="Sign in" onPress={() => run(() => signIn(email, password))} disabled={busy || !email || !password} />
      )}
      {mode === 'in' ? <Btn label="Forgot password?" variant="secondary" onPress={() => { setMode('forgot'); setMsg(null); }} /> : null}
      {mode === 'forgot' ? <Btn label="Back to sign in" variant="secondary" onPress={() => { setMode('in'); setMsg(null); }} /> : null}
      {msg ? <Muted>{msg}</Muted> : null}
    </Card>
  );
}
