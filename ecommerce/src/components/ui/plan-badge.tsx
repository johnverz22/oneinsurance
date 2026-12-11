import { cn } from '@/lib/utils'

interface PlanBadgeProps {
  tone?: 'success' | 'warning'
  children: React.ReactNode
  className?: string
}

/**
 * Fixed-height pill used in plan card headers. The fixed height + `leading-none`
 * keeps every badge on the same centre line as the provider name beside it.
 */
export function PlanBadge({ tone = 'success', children, className }: PlanBadgeProps) {
  return <span className={cn('plan-badge', `plan-badge--${tone}`, className)}>{children}</span>
}
