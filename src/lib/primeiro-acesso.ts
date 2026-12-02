export function montarLinkConvite(origem: string, token: string) {
  const url = new URL('/primeiro-acesso', origem)
  url.hash = new URLSearchParams({ token }).toString()
  return url.toString()
}

export function validarSenhaInicial(senha: string, confirmar: string) {
  if (senha.length < 10 || senha.length > 128 || !/[a-zA-Z]/.test(senha) || !/[0-9]/.test(senha)) {
    return 'A senha deve ter de 10 a 128 caracteres, incluindo letras e números.'
  }
  if (senha !== confirmar) return 'As senhas não conferem.'
  return null
}

export async function concluirConvite(
  input: { token: string; senha: string; confirmar: string },
  operacoes: { verificar: (token: string) => Promise<boolean>; atualizar: (senha: string) => Promise<boolean> },
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const erro = validarSenhaInicial(input.senha, input.confirmar)
  if (erro) return { ok: false, erro }
  if (!/^[a-zA-Z0-9_-]{1,256}$/.test(input.token) || !(await operacoes.verificar(input.token))) {
    return { ok: false, erro: 'Convite inválido, vencido ou já utilizado. Solicite um novo acesso ao administrador.' }
  }
  if (!(await operacoes.atualizar(input.senha))) {
    return { ok: false, erro: 'Não foi possível definir a senha. Solicite a recuperação de acesso ao administrador.' }
  }
  return { ok: true }
}
