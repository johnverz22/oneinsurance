export interface CtplFaqItem {
  id: string
  q: string
  a: string
}

/**
 * Deduplicated CTPL FAQs merged from the v1 and v2 mockups.
 * Used both by <FaqSection /> and the FAQPage JSON-LD in page.tsx.
 */
export const CTPL_FAQS: CtplFaqItem[] = [
  {
    id: 'what-is-ctpl',
    q: 'What is CTPL, and when do I need it?',
    a: 'Compulsory Third Party Liability (CTPL) is required by the LTO for motor vehicle registration and renewal in the Philippines. It covers eligible bodily injury or death caused to a third party—or, in certain cases, a passenger—arising from the use of the insured vehicle.',
  },
  {
    id: 'how-much-can-ctpl-pay',
    q: 'How much can CTPL pay?',
    a: 'The Insurance Commission lists a third-party liability limit of ₱200,000 per accident. The amount payable depends on the type of claim and the applicable benefit schedule.',
  },
  {
    id: 'repairs-or-property-damage',
    q: 'Does CTPL pay for repairs or property damage?',
    a: 'No. Basic CTPL covers eligible injury or death. Repairs to your own vehicle or damage to someone else’s property require separate coverage, such as comprehensive motor insurance.',
  },
  {
    id: 'already-have-comprehensive',
    q: 'What if I already have comprehensive motor insurance?',
    a: 'Ask your insurer whether your comprehensive policy includes CTPL and whether you have the appropriate Certificate of Cover for registration.',
  },
  {
    id: 'certificate-of-cover',
    q: 'What is a Certificate of Cover?',
    a: 'The Certificate of Cover, or COC, is proof of insurance for LTO registration. Keep your Certificate of Cover ready and confirm with your insurer how it is submitted or validated for your transaction.',
  },
  {
    id: 'how-long-does-ctpl-last',
    q: 'How long does CTPL last?',
    a: 'CTPL is available in one-year and three-year terms. Check the dates shown on your certificate and confirm which term applies to your registration with your insurer.',
  },
  {
    id: 'what-does-no-fault-mean',
    q: 'What does “no-fault” mean?',
    a: 'An eligible injury or death claim can qualify without proof of fault, up to the no-fault limit stated in your policy’s schedule of benefits.',
  },
  {
    id: 'who-can-use-ctpl',
    q: 'Who can use CTPL?',
    a: 'Any registered vehicle owner needs CTPL. The plan you choose depends on your vehicle class—such as motorcycle, private car, tourist car, truck, or public utility vehicle.',
  },
  {
    id: 'how-to-start-a-claim',
    q: 'How do I start a claim?',
    a: 'Notify the insurer promptly using the contact details on your policy. Keep the police report and relevant medical records or receipts. The Insurance Commission states that written notice must be filed with the insurer within six months of the accident.',
  },
]
