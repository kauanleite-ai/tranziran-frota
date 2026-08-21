import 'server-only'

const LOCAL_APP_URL = 'http://localhost:3000'

export function getAppUrl() {
  const configuredUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim()

  if (!configuredUrl) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'NEXT_PUBLIC_APP_URL deve ser configurada explicitamente neste ambiente.'
      )
    }

    return LOCAL_APP_URL
  }

  let parsedUrl: URL

  try {
    parsedUrl = new URL(configuredUrl)
  } catch {
    throw new Error(
      'NEXT_PUBLIC_APP_URL deve ser uma URL absoluta válida.'
    )
  }

  if (
    parsedUrl.protocol !== 'http:' &&
    parsedUrl.protocol !== 'https:'
  ) {
    throw new Error(
      'NEXT_PUBLIC_APP_URL deve usar o protocolo http ou https.'
    )
  }

  if (
    parsedUrl.pathname !== '/' ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error(
      'NEXT_PUBLIC_APP_URL deve conter somente a origem da aplicação.'
    )
  }

  return parsedUrl.origin
}
