import Image from 'next/image'

interface InsurerLogoItem {
  name: string
  logo: string
}

const CTPL_PARTNER_LOGOS: InsurerLogoItem[] = [
  { name: 'Pacific Cross', logo: '/images/providers/5 Pacific Cross.svg' },
  { name: 'Standard Insurance', logo: '/images/providers/3 standard ins.svg' },
  { name: 'Pioneer', logo: '/images/providers/4 pioneer ins.svg' },
  { name: 'April', logo: '/images/providers/april.png' },
  { name: 'PhilCare', logo: '/images/providers/8 philcare.svg' },
  { name: 'Paramount', logo: '/images/providers/6 paramount ins.svg' },
  { name: 'Oona', logo: '/images/providers/1 Oona.svg' },
  { name: 'Medicard', logo: '/images/providers/medicard.png' },
  { name: 'Mercantile', logo: '/images/providers/mercantile.png' },
  { name: 'AXA', logo: '/images/providers/7 axa phils.svg' },
  { name: 'Maxicare', logo: '/images/providers/9 maxicare.svg' },
  { name: 'Malayan Insurance', logo: '/images/providers/2 Malayan.svg' },
]

export function InsurerLogosStrip() {
  return (
    <div className="bg-ifrc-embed pt-10 sm:pt-14">
      <div className="ctpl-logo-marquee" aria-label="Insurance partners">
        <div className="ctpl-logo-marquee__track">
          <div className="ctpl-logo-marquee__group">
            {CTPL_PARTNER_LOGOS.map((item) => (
              <div key={item.name} className="ctpl-logo-marquee__slide">
                <Image
                  src={item.logo}
                  alt={item.name}
                  width={180}
                  height={70}
                  className="dark:brightness-95"
                />
              </div>
            ))}
          </div>
          <div className="ctpl-logo-marquee__group" aria-hidden="true">
            {CTPL_PARTNER_LOGOS.map((item) => (
              <div key={`${item.name}-dup`} className="ctpl-logo-marquee__slide">
                <Image
                  src={item.logo}
                  alt=""
                  width={180}
                  height={70}
                  className="dark:brightness-95"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
