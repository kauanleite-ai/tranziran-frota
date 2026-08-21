import {
  type ReactNode,
} from 'react'


export function MobileActionBar({
  children,
}: {
  children: ReactNode
}) {

  return (
    <div
      className="
        fixed inset-x-0 bottom-0
        z-30
        flex min-h-[68px]
        items-center gap-2
        border-t border-line
        bg-white
        p-3
        pb-[max(12px,env(safe-area-inset-bottom))]
      "
    >
      {children}
    </div>
  )
}