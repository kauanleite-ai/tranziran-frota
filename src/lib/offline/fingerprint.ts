function normalizeForJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeForJson)
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, normalizeForJson(entry)])
    )
  }

  return value
}

export function canonicalJson(value: unknown) {
  return JSON.stringify(normalizeForJson(value))
}

export async function sha256Hex(value: unknown) {
  const bytes = new TextEncoder().encode(canonicalJson(value))
  const digest = await crypto.subtle.digest('SHA-256', bytes)

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

export function submissionFingerprintSource<
  T extends {
    offline?: { payload_hash?: string } & Record<string, unknown>
  },
>(submission: T) {
  if (!submission.offline) return submission

  const offline: Record<string, unknown> = { ...submission.offline }
  delete offline.payload_hash

  return {
    ...submission,
    offline,
  }
}
