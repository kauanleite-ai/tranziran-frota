'use client'

import { createContext, useContext, type ReactNode } from 'react'

const MobileNavigationContext = createContext<string[] | null>(null)

export function MobileNavigationProvider({ allowedCodes, children }: { allowedCodes: string[] | null; children: ReactNode }) {
  return <MobileNavigationContext.Provider value={allowedCodes}>{children}</MobileNavigationContext.Provider>
}

export function useMobileNavigationCodes() {
  return useContext(MobileNavigationContext)
}
