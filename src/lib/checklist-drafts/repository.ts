/** Rascunhos online em edição; não representam operações de envio. */
export type DraftJson = null | boolean | number | string | DraftJson[] | { [key: string]: DraftJson }
export type DraftPayload = { [key: string]: DraftJson }

export type ChecklistDraft = {
  version: 1
  userId: string
  id: string
  revision: number
  updatedAt: string
  payload: DraftPayload
}

export type DraftList = {
  drafts: ChecklistDraft[]
  corruptedKeys: string[]
}

/** Contrato assíncrono para permitir a substituição futura do armazenamento. */
export interface ChecklistDraftRepository {
  get(userId: string, id: string): Promise<ChecklistDraft | null>
  list(userId: string): Promise<DraftList>
  save(input: Pick<ChecklistDraft, 'userId' | 'id' | 'payload'>, expectedRevision: number | null): Promise<ChecklistDraft>
  remove(userId: string, id: string, expectedRevision: number): Promise<void>
}
