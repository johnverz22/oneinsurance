import type { CtplFaqItem } from '@/constants/ctpl/faqs'

export type HealthFaqItem = CtplFaqItem

/**
 * Health insurance FAQs, kept in sync with the Health Insurance landing mockup (four disclosures).
 * Used both by <FaqSection /> and the FAQPage JSON-LD in page.tsx.
 */
export const HEALTH_FAQS: HealthFaqItem[] = [
  {
    id: 'which-plans-can-i-compare',
    q: 'Which plans can I compare?',
    a: 'The IFRC form helps you explore Maxicare PRIMA and Oona Critical Illness options based on the needs you select.',
  },
  {
    id: 'compare-for-family-member',
    q: 'Can I compare plans for a family member?',
    a: 'The form lets you indicate whether you are looking for a plan for yourself, a child, a spouse or another dependent. Check eligibility with the provider.',
  },
  {
    id: 'check-clinic-or-doctor',
    q: 'How do I check whether my clinic or doctor is included?',
    a: 'Check the provider directory for the specific plan and confirm that the clinic, doctor and services you need are covered.',
  },
  {
    id: 'help-with-existing-policy',
    q: 'How do I get help with an existing policy or claim?',
    a: 'Use the claims support section to contact IFRC’s service team for guidance on the next steps.',
  },
]
