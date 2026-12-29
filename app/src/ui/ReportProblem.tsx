import { useState } from 'react';
import { FoodApiError, REPORT_REASONS, reportFood, type ReportReasonId } from '../lib/foodApi';
import { Btn, Card, Chip, ChipRow, Field, Heading, Muted } from './components';

/** "Report a problem" for a database food. Sends only the food id, a reason and an optional note. */
export function ReportProblem({ foodId }: { foodId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReasonId | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  if (state === 'sent') return <Muted>Thanks. We will look at this food.</Muted>;
  if (!open) return <Btn label="Report a problem" variant="secondary" onPress={() => setOpen(true)} />;

  const send = async () => {
    if (!reason) return;
    setState('sending');
    setError('');
    try {
      await reportFood(foodId, reason, note);
      setState('sent');
    } catch (e) {
      setError(e instanceof FoodApiError ? e.message : 'The report could not be sent.');
      setState('idle');
    }
  };

  return (
    <Card>
      <Heading>What is wrong with this food?</Heading>
      <ChipRow>
        {REPORT_REASONS.map((r) => <Chip key={r.id} label={r.label} selected={reason === r.id} onPress={() => setReason(r.id)} />)}
      </ChipRow>
      <Field label="Details (optional)" value={note} onChangeText={setNote} maxLength={200} placeholder="For example: the package says 150 kcal" />
      <Muted>Only the food, your choice and this note are sent. Nothing about you.</Muted>
      {error ? <Muted>{error}</Muted> : null}
      <Btn label={state === 'sending' ? 'Sending…' : 'Send report'} onPress={send} disabled={!reason || state === 'sending'} />
      <Btn label="Cancel" variant="secondary" onPress={() => setOpen(false)} />
    </Card>
  );
}
