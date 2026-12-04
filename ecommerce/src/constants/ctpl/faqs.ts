export interface CtplFaqItem {
  id: string
  q: string
  a: string
}

/**
 * CTPL FAQs, kept in sync with the CTPL v1 landing mockup (eight disclosures).
 * Used both by <FaqSection /> and the FAQPage JSON-LD in page.tsx.
 */
export const CTPL_FAQS: CtplFaqItem[] = [
  {
    id: 'what-is-ctpl',
    q: 'What is CTPL, and when do I need it?',
    a: 'Compulsory Third Party Liability is required for motor vehicle registration and renewal in the Philippines. It covers eligible injuries or deaths arising from use of the insured vehicle. Passenger coverage can apply in certain cases.',
  },
  {
    id: 'how-much-can-ctpl-pay',
    q: 'How much can CTPL pay?',
    a: 'The Insurance Commission lists a third-party liability limit of ₱200,000 per accident. The amount payable depends on the type of claim and the applicable benefit schedule.',
  },
  {
    id: 'repairs-or-property-damage',
    q: 'Does CTPL pay for repairs or property damage?',
    a: 'Basic CTPL covers eligible injury or death. Repairs to your vehicle or damage to someone else’s property require separate coverage.',
  },
  {
    id: 'already-have-comprehensive',
    q: 'What if I already have comprehensive motor insurance?',
    a: 'Ask your insurer whether your comprehensive policy includes CTPL and whether you have the appropriate Certificate of Cover for registration.',
  },
  {
    id: 'certificate-of-cover',
    q: 'What is a Certificate of Cover?',
    a: 'The Certificate of Cover, or COC, is proof of insurance for LTO registration. Ask your insurer how it is submitted or validated for your transaction.',
  },
  {
    id: 'how-long-does-ctpl-last',
    q: 'How long does CTPL last?',
    a: 'CTPL is available in one-year and three-year terms. Check the dates on your certificate and confirm which term applies to your registration with your insurer.',
  },
  {
    id: 'what-does-no-fault-mean',
    q: 'What does “no-fault” mean?',
    a: 'An eligible injury or death claim can qualify without proof of fault. The Insurance Commission lists a limit of ₱30,000 per person for this benefit.',
  },
  {
    id: 'how-to-start-a-claim',
    q: 'How do I start a claim?',
    a: 'Notify the insurer promptly using the contact details on your policy. Keep the police report and relevant medical records or receipts. The Insurance Commission says written notice must be filed with the insurer within six months of the accident.',
  },
]
