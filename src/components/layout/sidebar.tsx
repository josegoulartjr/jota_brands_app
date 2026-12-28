'use client'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LayoutDashboard, Briefcase, Users, FileText, TrendingUp, Settings, Kanban, LogOut, Receipt, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { supabase } from '@/lib/supabase'

const nav = [
  { href: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/jobs', icon: Briefcase, label: 'Jobs' },
  { href: '/kanban', icon: Kanban, label: 'Kanban' },
  { href: '/clientes', icon: Users, label: 'Clientes' },
  { href: '/relatorio', icon: FileText, label: 'Relatório' },
  { href: '/financeiro', icon: TrendingUp, label: 'Financeiro' },
  { href: '/faturas', icon: Receipt, label: 'Faturas' },
  { href: '/lixeira', icon: Trash2, label: 'Lixeira' },
  { href: '/configuracoes', icon: Settings, label: 'Config.' },
]

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <aside className="w-16 lg:w-56 flex flex-col py-5 shrink-0" style={{ backgroundColor: '#1C1C1C', borderRight: '1px solid #2A2A2A' }}>
      {/* Logo */}
      <div className="flex justify-center mb-8 px-3">
        <Image
          src="/logo.svg"
          alt="Jota Brands"
          width={140}
          height={140}
          className="w-10 h-10 lg:w-36 lg:h-36"
        />
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 space-y-0.5">
        {nav.map(({ href, icon: Icon, label }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                active
                  ? 'text-white'
                  : 'hover:bg-white/5'
              )}
              style={active ? { backgroundColor: '#B72818', color: '#fff' } : { color: '#888' }}
            >
              <Icon size={17} className="shrink-0" />
              <span className="hidden lg:block">{label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="px-2 mt-2 space-y-2">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium w-full transition-all duration-150 hover:bg-white/5"
          style={{ color: '#888' }}
        >
          <LogOut size={17} className="shrink-0" />
          <span className="hidden lg:block">Sair</span>
        </button>
        <div className="px-2 hidden lg:block">
          <p className="text-xs" style={{ color: '#444' }}>v1.0.0</p>
        </div>
      </div>
    </aside>
  )
}
