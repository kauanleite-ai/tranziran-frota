'use client'

import {
  finalizarChecklist,
  type FinalizarChecklistInput,
} from '@/lib/actions/checklists'
import { getOfflineDatabase } from '@/lib/offline/database'
import { runPendingSync } from '@/lib/offline/sync-engine'
import type {
  OfflineChecklistSubmission,
  OfflinePhoto,
} from '@/lib/offline/types'
import { createClient } from '@/lib/supabase/client'

async function uploadPhotoToSupabase(photo: OfflinePhoto) {
  const supabase = createClient()
  const { error } = await supabase.storage
    .from('checklist-fotos')
    .upload(photo.storagePath, photo.blob, {
      contentType: photo.mimeType,
      cacheControl: '3600',
      upsert: false,
    })

  if (
    error &&
    !error.message.toLowerCase().includes('duplicate') &&
    !error.message.toLowerCase().includes('already exists')
  ) {
    throw new Error(`Erro ao enviar foto: ${error.message}`)
  }
}

async function submitChecklistToServer(payload: OfflineChecklistSubmission) {
  return finalizarChecklist(
    payload as unknown as FinalizarChecklistInput
  ) as Promise<{ checklistId: string }>
}

let activeSync: Promise<{ processed: number; synced: number }> | null = null

export function triggerOfflineSync(options: { force?: boolean } = {}) {
  if (activeSync) return activeSync

  activeSync = runPendingSync(
    {
      database: getOfflineDatabase(),
      isOnline: () => navigator.onLine,
      uploadPhoto: uploadPhotoToSupabase,
      submitChecklist: submitChecklistToServer,
      now: () => new Date(),
    },
    options
  ).finally(() => {
    activeSync = null
  })

  return activeSync
}
