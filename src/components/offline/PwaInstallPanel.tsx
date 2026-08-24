'use client'

import { Download, Share } from 'lucide-react'
import { useEffect, useState } from 'react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaInstallPanel() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null)
  const [standalone, setStandalone] = useState(false)
  const [isIos, setIsIos] = useState(false)

  useEffect(() => {
    const detectPlatform = window.setTimeout(() => {
      setStandalone(
        window.matchMedia('(display-mode: standalone)').matches ||
          Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
      )
      setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent))
    }, 0)

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as InstallPromptEvent)
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => {
      window.clearTimeout(detectPlatform)
      window.removeEventListener('beforeinstallprompt', onPrompt)
    }
  }, [])

  if (standalone) {
    return (
      <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        Aplicativo instalado e aberto em modo independente.
      </div>
    )
  }

  if (prompt) {
    return (
      <button
        type="button"
        onClick={async () => {
          await prompt.prompt()
          await prompt.userChoice
          setPrompt(null)
        }}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[8px] border border-navy-100 bg-navy-50 px-3 text-sm font-semibold text-navy-800"
      >
        <Download className="h-4 w-4" />
        Instalar Tranziran Frota
      </button>
    )
  }

  if (isIos) {
    return (
      <div className="flex gap-2 rounded-[8px] border border-navy-100 bg-navy-50 px-3 py-3 text-xs leading-5 text-navy-800">
        <Share className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          No Safari, toque em Compartilhar e depois em “Adicionar à Tela de
          Início”.
        </span>
      </div>
    )
  }

  return null
}
