import Image from 'next/image'
import { cn } from '@/lib/utils'
import type { ResolvedInsurerLogo } from '@/utils/travel/insurer-logo'

interface InsurerLogoProps {
  logo: ResolvedInsurerLogo
  alt: string
  /**
   * - `tile`: white 200×80 tile, used on premium cards after the plan step.
   * - `bare`: logo only, for containers that already provide the white tile.
   * - `plan-card`: the responsive logo slot inside a plan card on /plans.
   * - `notice`: compact inline logo (28px tall) for uninsurable / partial notices.
   */
  variant?: 'tile' | 'bare' | 'plan-card' | 'notice'
  className?: string
}

/** Insurer logo at the same large size used on the plan cards. */
export function InsurerLogo({ logo, alt, variant = 'tile', className }: InsurerLogoProps) {
  return (
    <div
      className={cn(
        variant === 'plan-card' ? 'travel-insurer-logo' : ['insurer-logo', `insurer-logo--${variant}`],
        className
      )}
    >
      <Image src={logo.src} alt={alt} width={logo.width} height={logo.height} unoptimized />
    </div>
  )
}
