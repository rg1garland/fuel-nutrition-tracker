import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { accountApi, ApiError } from '../lib/accountApi';
import { Btn, Card, Field, Heading, Muted, Screen } from '../ui/components';

export default function Reset() {
  const params = useLocalSearchParams<{ token?: string }>();
  const router = useRouter();
  // Keep the token in state, then take it out of the address bar so it is not left in history.
  const [token] = useState(() => (typeof params.token === 'string' ? params.token : ''));
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || !token) return;
    const t = setTimeout(() => window.history.replaceState(null, '', '/reset'), 400);
    return () => clearTimeout(t);
  }, [token]);

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      await accountApi.reset(token, password);
      setDone(true);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Heading>Choose a new password</Heading>
        {!token ? <Muted>This link is missing its code. Ask for a new reset email from Settings.</Muted> : done ? (
          <>
            <Muted>Your password was changed and you were signed out everywhere. Sign in with the new one.</Muted>
            <Btn label="Go to Settings" onPress={() => router.replace('/settings')} />
          </>
        ) : (
          <>
            <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
            <Muted>At least 10 characters.</Muted>
            <Btn label="Change password" onPress={submit} disabled={busy || password.length < 10} />
          </>
        )}
        {msg ? <Muted>{msg}</Muted> : null}
      </Card>
    </Screen>
  );
}
