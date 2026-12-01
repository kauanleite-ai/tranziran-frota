import Link from 'next/link'
import { Menu } from 'lucide-react'
import { MobileSignOutButton } from './MobileSignOutButton'

export function MobileAccountMenu({ canManageUsers }: { canManageUsers: boolean }) {
  return <details className="relative">
    <summary aria-label="Abrir menu da conta" className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-lg border border-line bg-white text-ink-secondary [&::-webkit-details-marker]:hidden">
      <Menu className="h-5 w-5" aria-hidden />
    </summary>
    <nav aria-label="Conta" className="absolute right-0 top-12 z-50 w-52 space-y-1 rounded-xl border border-line bg-white p-2 shadow-lg">
      <Link href="/mobile/perfil" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Meu perfil</Link>
      {canManageUsers && <Link href="/mobile/configuracoes/usuarios" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Usuários</Link>}
      <MobileSignOutButton />
    </nav>
  </details>
}
