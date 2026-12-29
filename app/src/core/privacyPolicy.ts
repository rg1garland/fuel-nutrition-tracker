import { MIN_AGE, POLICY_VERSION } from './policy';

export interface PolicySection {
  heading: string;
  body: string[];
}

/** DRAFT wording for review by a lawyer before launch. Change POLICY_VERSION here and on the server when this changes. */
export const PRIVACY_POLICY: { version: string; draft: boolean; sections: PolicySection[] } = {
  version: POLICY_VERSION,
  draft: true,
  sections: [
    {
      heading: 'What this is',
      body: [
        'Fuel helps you track food and nutrition. This draft policy explains what we keep, why, and the choices you have. It has not been reviewed by a lawyer and will change before launch.',
        `You must be at least ${MIN_AGE} to create an account.`,
      ],
    },
    {
      heading: 'What we keep',
      body: [
        'On your device: everything you log, your foods and meals, your targets, and any personal details you enter (sex, age, weight, height, activity, goal).',
        'If you create an account: your email, a scrambled (hashed) password, and an encrypted-in-transit copy of the data above so your devices stay in step. We also keep a log of the choices you make about consent, and your plan and billing status.',
        'Training files you import are reduced to summaries (date, type, duration, distance, calories). The files themselves are not kept.',
      ],
    },
    {
      heading: 'What we do not do',
      body: [
        'We do not sell your data. We do not show ads based on your food, health or training data.',
        'Nutrition numbers and reports are general wellness information. They are not medical advice and do not diagnose or treat anything.',
      ],
    },
    {
      heading: 'AI-written reports',
      body: [
        'Off unless you turn it on, and only on paid plans. If you turn it on, a summary of your day (food, nutrients, training summaries) is sent to Anthropic to write the report. We ask Anthropic not to keep it. You can turn this off at any time.',
      ],
    },
    {
      heading: 'Who else sees data',
      body: [
        'Food lookups go through our server to the USDA and Open Food Facts. We send only the search words, the barcode or the food\u2019s database id (to get its serving sizes).',
        'If you tap "Report a problem" on a food, we store the food\u2019s id, the reason you chose and any note you type, with the time. It is not linked to your account, device or address.',
        'Stripe handles payments; we never see your card number. An email provider sends password-reset emails.',
      ],
    },
    {
      heading: 'Your choices',
      body: [
        'You can export everything we hold about you and delete your account and its data from Settings. Deleting your account also cancels any subscription.',
        'Copies in server backups are removed on the normal backup schedule.',
      ],
    },
  ],
};
