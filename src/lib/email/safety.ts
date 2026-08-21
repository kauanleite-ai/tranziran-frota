import 'server-only'

export const EMAIL_SANDBOX_MESSAGE =
  'EMAIL_PROVIDER=sandbox: envio externo suprimido pelo ambiente.'

export function emailSandboxAtivo() {
  return (
    process.env.EMAIL_PROVIDER?.trim().toLowerCase() ===
    'sandbox'
  )
}
