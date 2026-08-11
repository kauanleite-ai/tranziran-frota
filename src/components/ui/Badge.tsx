import { cn } from '@/utils'

interface BadgeProps {
  children: React.ReactNode
  variant?:
    | 'green'
    | 'red'
    | 'yellow'
    | 'blue'
    | 'gray'
    | 'orange'
    | 'purple'
  className?: string
}

const variantClasses = {
  green: 'trz-badge-success',
  red: 'trz-badge-danger',
  yellow: 'trz-badge-warning',
  blue: 'trz-badge-info',
  gray: 'trz-badge-neutral',
  orange: 'trz-badge-orange',
  purple: 'trz-badge-purple',
}

export function Badge({
  children,
  variant = 'gray',
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'trz-badge',
        variantClasses[variant],
        className
      )}
    >
      {children}
    </span>
  )
}