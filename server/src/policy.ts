/** Must match app/src/core/policy.ts. Bump it whenever the privacy policy or consent wording changes. */
export const POLICY_VERSION = '2026-11-draft-2';
export const MIN_AGE = 16;
export const CONSENT_KINDS = ['ai_report', 'health_data_sync'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];
