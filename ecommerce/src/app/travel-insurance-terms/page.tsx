import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { Footer } from '@/components/layout/footer'
import { getPersistedAgentCode } from '@/lib/agent-code-server'

export const metadata: Metadata = {
  title: 'Travel Insurance Terms and Conditions | One Insurance',
  description:
    'Terms and conditions for booking travel insurance through One Insurance, including booking, cancellation, payment, and data privacy terms.',
}

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: 'Online Booking Terms and Conditions',
    body: 'You agree to provide accurate and complete information during the booking process. All bookings are subject to availability and confirmation. You are responsible for ensuring that all traveller information is correct before submission.',
  },
  {
    title: 'Conditions of Carriage',
    body: 'Travel is subject to the conditions of carriage of the respective carriers. These conditions may limit or exclude liability for death, injury, delay, loss, or damage to baggage.',
  },
  {
    title: 'Out-of-Sequence Policy',
    body: 'Tickets must be used in the sequence shown on the itinerary. Failure to use any portion of the ticket in sequence may result in the cancellation of remaining segments without refund.',
  },
  {
    title: 'Fare Rules and Most Restrictive Fare Rule',
    body: 'All fares are subject to specific rules and restrictions including, but not limited to, advance purchase requirements, minimum and maximum stay requirements, and change/cancellation penalties. The most restrictive fare rule applies when multiple fare types are combined.',
  },
  {
    title: 'Travel Insurance',
    body: 'Travel insurance coverage is provided as per the selected plan. Coverage includes medical expenses, trip cancellations, delays, and other benefits as specified in your policy document. Please review your policy carefully to understand coverage limits and exclusions.',
  },
  {
    title: 'Cancellation and Refund Policy',
    body: 'Cancellations must be submitted in accordance with the terms of your insurance policy. Refunds, if applicable, will be processed according to the policy terms and may be subject to administrative fees. Refund requests must be submitted within the timeframe specified in your policy.',
  },
  {
    title: 'Prohibition on Hazardous Materials',
    body: 'You agree not to carry or attempt to carry any hazardous materials, dangerous goods, or prohibited items as defined by international aviation regulations and local laws. Violation of this prohibition may result in legal action and denial of coverage.',
  },
  {
    title: 'Data Privacy Policy',
    body: (
      <>
        <p>
          We are committed to protecting your personal information in accordance with the Data
          Privacy Act of 2012 (Republic Act No. 10173). By agreeing to these terms, you confirm
          that you have read and understood our Data Privacy Policy and give your consent to the
          collection, use, monitoring, recording, and disclosure or transfer of your Personal
          Information for the following purposes:
        </p>
        <ul className="ml-4 list-disc list-inside space-y-2">
          <li>Processing your insurance application and policy</li>
          <li>Providing customer service and support</li>
          <li>Complying with legal and regulatory requirements</li>
          <li>Improving our services and products</li>
          <li>Communicating with you about your policy and related services</li>
        </ul>
      </>
    ),
  },
  {
    title: 'Third-Party Booking Authorization',
    body: 'If you are booking for third parties and/or co-passengers, you attest that you have the authority to disclose and share their Personal Information to us and our service providers in accordance with our Data Privacy Policy. You confirm that you have obtained the necessary consent from all travellers to share their information for the purposes of processing their travel insurance.',
  },
  {
    title: 'Payment Terms',
    body: 'By utilizing the IFRC Digitech Online Payment Gateway, you agree to adhere to the payment terms and conditions. This service facilitates the remittance of insurance premiums through secure electronic payment methodologies. All payments are processed in accordance with our payment gateway terms and conditions.',
  },
  {
    title: 'Contact Information',
    body: (
      <>
        <p>For any inquiries or concerns regarding these terms and conditions, please contact us:</p>
        <ul className="ml-4 list-none space-y-2">
          <li>
            <strong>Email:</strong> concierge@ifrcinsurance.com
          </li>
          <li>
            <strong>Phone:</strong> +632 8633 5681
          </li>
          <li>
            <strong>Address:</strong> 6th Floor Padilla Building, F. Ortigas Jr. Road, Ortigas
            Center, Pasig City
          </li>
        </ul>
      </>
    ),
  },
]

export default async function TravelInsuranceTermsPage() {
  const agentCode = await getPersistedAgentCode()

  return (
    <div className="flex min-h-dvh flex-col bg-[#fcfdfb] text-[var(--text-main)] antialiased dark:bg-[#1c1e1e] dark:text-[var(--text-main)]">
      <Header agentCode={agentCode} currentProductName="Terms & Conditions" />

      <main className="flex-1">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Travel Insurance Terms and Conditions
          </h1>
          <p className="mt-4 text-base leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            By clicking the agreement checkbox, you acknowledge and agree to the following terms
            and conditions:
          </p>

          <div className="mt-6 space-y-8 text-justify text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)] sm:text-base">
            {SECTIONS.map((s) => (
              <section key={s.title}>
                <h2 className="text-lg font-semibold text-[var(--text-main)] dark:text-[var(--text-main)]">
                  {s.title}
                </h2>
                <div className="mt-2 space-y-3">{s.body}</div>
              </section>
            ))}

            <p className="border-t border-[#dfe7df] pt-6 text-base text-[var(--text-muted)] dark:border-[#3d4140] dark:text-[var(--text-muted)]">
              These Terms and Conditions shall be construed and governed in accordance with the
              laws of the Republic of the Philippines. We reserve the right to amend these terms at
              any time, and all revisions shall be communicated through our official channels.
            </p>
          </div>
        </div>
      </main>

      <Footer agentCode={agentCode} />
    </div>
  )
}
