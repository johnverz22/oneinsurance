import type { CtplVehicleClass } from '@/types/ctpl-insurance'

// ---------------------------------------------------------------------------
// Vehicle class definition — drives every UI row in the "Get CTPL" section.
// ---------------------------------------------------------------------------

export interface CtplVehicleClassDef {
  /** Enum value sent to the backend as ProductType. */
  code: CtplVehicleClass
  /** Display title shown in the plan row heading. */
  title: string
  /** Longer descriptor shown beneath the title. */
  subtitle: string
  /**
   * Bullet points that explain what this vehicle class covers.
   * Copy sourced from the v2 mockup at developers.oneinsurance.shop.
   */
  benefitBullets: string[]
  /**
   * `true` = rendered as a prominent image card (Motorcycle, Private Car,
   * Tourist Car, Light & Medium Truck).
   * `false` = compact list row (Taxi/PUJ/Mini Bus, Heavy Truck, PUB Bus).
   */
  featured: boolean
  /**
   * Local image filename under /images/mockups/ctpl/ — only set for featured
   * classes that have a product image (see CT-00-4).
   */
  imageSlug?: string
  /** Used to build the "See full benefits" link path. */
  benefitPageSlug: string
  /** Optional sample model badge shown on the COC card (e.g. Honda Click 125i). */
  modelBadge?: string
  /** Optional sample policy number shown on the COC card. */
  samplePolicyNo?: string
}

// ---------------------------------------------------------------------------
// Canonical vehicle class list — order matches the v2 mockup top-to-bottom.
//
// D3 decision: no static prices here; the BFF returns live premium values.
// ---------------------------------------------------------------------------

export const CTPL_VEHICLE_CLASSES: CtplVehicleClassDef[] = [
  {
    code: 'MOTORCYCLE',
    title: 'Motorcycle',
    subtitle: 'Motorcycles, tricycles and trailers',
    featured: true,
    imageSlug: '3d-motorcyle.png', // intentional: matches the mockup filename typo
    benefitPageSlug: 'motorcycle',
    modelBadge: 'Honda Click 125i',
    samplePolicyNo: 'POL-2612 598 5368',
    benefitBullets: [
      'Covers injury or death of another person',
      'Ride hailing included',
      'Certificate of Cover for LTO registration',
      'No hidden fees or fixers',
      '₱200,000 third-party liability limit',
    ],
  },
  {
    code: 'PRIVATECAR',
    title: 'Private Car',
    subtitle: 'Private cars, jeeps and utility vehicles',
    featured: true,
    imageSlug: '3d-private-car.png',
    benefitPageSlug: 'private-car',
    samplePolicyNo: 'POL-2612 598 5369',
    benefitBullets: [
      'Covers injury or death of another person',
      'Ride hailing included',
      'Certificate of Cover for LTO registration',
      'Online claim submission',
      '₱200,000 third-party liability limit',
    ],
  },
  {
    code: 'ACTC',
    title: 'Tourist Car',
    subtitle: 'Air-conditioned and tourist cars',
    featured: true,
    // No dedicated product image in the mockup for ACTC; uses gradient SVG.
    benefitPageSlug: 'ac-tourist-car',
    benefitBullets: [
      'Covers injury or death of another person',
      'No hidden fees or fixers',
      'Certificate of Cover for LTO registration',
      'Online claim submission',
      '₱200,000 third-party liability limit',
    ],
  },
  {
    code: 'LMT',
    title: 'Light & Medium Truck',
    subtitle: 'Light and medium trucks up to 3,930 kg',
    featured: true,
    // No dedicated product image in the mockup for LMT; uses gradient SVG.
    benefitPageSlug: 'light-truck',
    benefitBullets: [
      'Covers injury or death of another person',
      'No hidden fees or fixers',
      'Certificate of Cover for LTO registration',
      'Online claim submission',
      '₱200,000 third-party liability limit',
    ],
  },
  {
    code: 'TPMB',
    title: 'Taxi, PUJ & Mini Bus',
    subtitle: 'Taxis, PUJs and minibuses',
    featured: false,
    benefitPageSlug: 'taxi-puj',
    benefitBullets: [
      'Covers injury or death of another person',
      'No hidden fees or fixers',
      'Certificate of Cover for LTO registration',
      'Online claim submission',
      '₱200,000 third-party liability limit',
    ],
  },
  {
    code: 'HTPB',
    title: 'Heavy Truck & Private Bus',
    subtitle: 'Heavy trucks and private buses over 3,930 kg',
    featured: false,
    benefitPageSlug: 'heavy-truck',
    benefitBullets: [
      'Covers injury or death of another person',
      'No hidden fees or fixers',
      'Certificate of Cover for LTO registration',
      'Online claim submission',
      '₱200,000 third-party liability limit',
    ],
  },
  {
    code: 'PTB',
    title: 'PUB / Tourist Bus',
    subtitle: 'Public utility buses and tourist buses',
    featured: false,
    benefitPageSlug: 'pub-bus',
    benefitBullets: [
      'Covers injury or death of another person',
      'No hidden fees or fixers',
      'Certificate of Cover for LTO registration',
      'Online claim submission',
      '₱200,000 third-party liability limit',
    ],
  },
]
