import { PRIVACY_POLICY } from '../core/privacyPolicy';
import { Body, Card, Heading, Muted, Screen } from '../ui/components';

export default function Privacy() {
  return (
    <Screen>
      <Muted>{`Version ${PRIVACY_POLICY.version}${PRIVACY_POLICY.draft ? ' · draft, not yet reviewed by a lawyer' : ''}`}</Muted>
      {PRIVACY_POLICY.sections.map((s) => (
        <Card key={s.heading}>
          <Heading>{s.heading}</Heading>
          {s.body.map((p) => <Body key={p}>{p}</Body>)}
        </Card>
      ))}
    </Screen>
  );
}
