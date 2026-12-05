const PUBLIC_ERROR_PREFIXES = [
  'Adicione uma foto obrigatoria',
  'Checklist-base incompleto',
  'Confirme o mapa visual',
  'Erro ao registrar KM e agenda do checklist',
  'Informe o contexto operacional',
  'Mapa visual',
  'O motorista informado',
  'O perfil informado',
  'O template informado',
  'O veiculo',
  'Selecione pelo menos um problema',
  'Usuario sem autorizacao',
]

export function publicChecklistFinalizationError(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  const normalized = message.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

  if (PUBLIC_ERROR_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return message
  }

  return 'Não foi possível finalizar o checklist. Nenhum novo envio deve ser feito até verificar o status.'
}

export function semFotosDaTentativa<T extends { fotos: unknown[] }>(item: T): T {
  return { ...item, fotos: [] }
}

// Apenas erros explícitos de dados, restrições, autorização ou regra de
// negócio provam rejeição da transação. Conexão, timeout, SQLSTATE 40003
// (statement_completion_unknown) e erros de gateway preservam a tentativa.
export function rollbackDefinitivoChecklist(error: { code?: string; message: string }): boolean {
  return !error.message.includes('CONFLICT') &&
    /^(?:22[0-9A-Z]{3}|23[0-9A-Z]{3}|42501|P0001)$/.test(error.code ?? '')
}
