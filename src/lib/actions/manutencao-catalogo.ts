'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'

import type {
  AcaoModulo,
} from '@/lib/auth/modulos'

import type {
  CatalogoArea,
  CatalogoCausa,
  CatalogoDefeito,
  CatalogoGrupo,
  CatalogoManutencao,
  CatalogoOrigemOS,
  CatalogoServico,
  SalvarAreaInput,
  SalvarCausaInput,
  SalvarDefeitoInput,
  SalvarGrupoInput,
  SalvarOrigemInput,
  SalvarServicoInput,
  TipoCatalogoManutencao,
} from '@/types/manutencao-catalogo'


async function exigirPermissao(
  acao: AcaoModulo
) {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      acao
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para esta operação no módulo de Manutenção.'
    )
  }

  return acesso
}


function validarNome(
  nome: string
) {
  const valor =
    nome.trim()

  if (
    valor.length <
    2
  ) {
    throw new Error(
      'Informe um nome válido.'
    )
  }

  return valor
}


function normalizarCodigo(
  valor: string
) {
  return valor
    .normalize('NFD')
    .replace(
      /[\u0300-\u036f]/g,
      ''
    )
    .toLowerCase()
    .trim()
    .replace(
      /[^a-z0-9]+/g,
      '_'
    )
    .replace(
      /^_+|_+$/g,
      ''
    )
}


function erroDuplicidade(
  codigo?: string
) {
  if (
    codigo === '23505'
  ) {
    throw new Error(
      'Já existe um cadastro igual ou equivalente.'
    )
  }
}


function revalidar() {
  revalidatePath(
    '/manutencao/catalogo'
  )

  revalidatePath(
    '/manutencao/os/nova'
  )
}


export async function carregarCatalogoManutencao():
Promise<CatalogoManutencao> {
  await exigirPermissao(
    'visualizar'
  )

  const supabase =
    await createClient()

  const [
    gruposResult,
    defeitosResult,
    servicosResult,
    causasResult,
    areasResult,
    origensResult,
  ] =
    await Promise.all([
      supabase
        .from(
          'manutencao_grupos'
        )
        .select(`
          id,
          nome,
          descricao,
          ordem,
          ativo
        `)
        .order(
          'ordem',
          {
            ascending: true,
          }
        )
        .order(
          'nome',
          {
            ascending: true,
          }
        ),

      supabase
        .from(
          'manutencao_defeitos'
        )
        .select(`
          id,
          grupo_id,
          nome,
          descricao,
          impeditivo,
          ativo
        `)
        .order(
          'nome',
          {
            ascending: true,
          }
        ),

      supabase
        .from(
          'manutencao_servicos'
        )
        .select(`
          id,
          grupo_id,
          nome,
          descricao,
          tempo_padrao_minutos,
          ativo
        `)
        .order(
          'nome',
          {
            ascending: true,
          }
        ),

      supabase
        .from(
          'manutencao_causas'
        )
        .select(`
          id,
          grupo_id,
          nome,
          descricao,
          ativo
        `)
        .order(
          'nome',
          {
            ascending: true,
          }
        ),

      supabase
        .from(
          'manutencao_areas'
        )
        .select(`
          id,
          nome,
          descricao,
          ativo
        `)
        .order(
          'nome',
          {
            ascending: true,
          }
        ),

      supabase
        .from(
          'manutencao_origens_os'
        )
        .select(`
          id,
          codigo,
          nome,
          descricao,
          automatico,
          ativo
        `)
        .order(
          'nome',
          {
            ascending: true,
          }
        ),
    ])

  const erro =
    gruposResult.error ||
    defeitosResult.error ||
    servicosResult.error ||
    causasResult.error ||
    areasResult.error ||
    origensResult.error

  if (erro) {
    throw new Error(
      erro.message
    )
  }

  return {
    grupos:
      (
        gruposResult.data ??
        []
      ) as CatalogoGrupo[],

    defeitos:
      (
        defeitosResult.data ??
        []
      ) as CatalogoDefeito[],

    servicos:
      (
        servicosResult.data ??
        []
      ) as CatalogoServico[],

    causas:
      (
        causasResult.data ??
        []
      ) as CatalogoCausa[],

    areas:
      (
        areasResult.data ??
        []
      ) as CatalogoArea[],

    origens:
      (
        origensResult.data ??
        []
      ) as CatalogoOrigemOS[],
  }
}


export async function salvarGrupoManutencao(
  input: SalvarGrupoInput
) {
  const editando =
    Boolean(
      input.id
    )

  const acesso =
    await exigirPermissao(
      editando
        ? 'editar'
        : 'criar'
    )

  const nome =
    validarNome(
      input.nome
    )

  const descricao =
    input.descricao
      ?.trim() ||
    null

  const ordem =
    Number.isFinite(
      input.ordem
    )
      ? Number(
          input.ordem
        )
      : 0

  const supabase =
    await createClient()

  const payload = {
    nome,
    descricao,
    ordem,
  }

  const resultado =
    editando
      ? await supabase
          .from(
            'manutencao_grupos'
          )
          .update(
            payload
          )
          .eq(
            'id',
            input.id as string
          )
      : await supabase
          .from(
            'manutencao_grupos'
          )
          .insert({
            ...payload,

            criado_por:
              acesso.userId,
          })

  if (
    resultado.error
  ) {
    erroDuplicidade(
      resultado.error.code
    )

    throw new Error(
      resultado.error.message
    )
  }

  revalidar()
}


export async function salvarDefeitoManutencao(
  input: SalvarDefeitoInput
) {
  const editando =
    Boolean(
      input.id
    )

  const acesso =
    await exigirPermissao(
      editando
        ? 'editar'
        : 'criar'
    )

  if (
    !input.grupo_id
  ) {
    throw new Error(
      'Selecione o sistema/grupo.'
    )
  }

  const nome =
    validarNome(
      input.nome
    )

  const payload = {
    grupo_id:
      input.grupo_id,

    nome,

    descricao:
      input.descricao
        ?.trim() ||
      null,

    impeditivo:
      Boolean(
        input.impeditivo
      ),
  }

  const supabase =
    await createClient()

  const resultado =
    editando
      ? await supabase
          .from(
            'manutencao_defeitos'
          )
          .update(
            payload
          )
          .eq(
            'id',
            input.id as string
          )
      : await supabase
          .from(
            'manutencao_defeitos'
          )
          .insert({
            ...payload,

            criado_por:
              acesso.userId,
          })

  if (
    resultado.error
  ) {
    erroDuplicidade(
      resultado.error.code
    )

    throw new Error(
      resultado.error.message
    )
  }

  revalidar()
}


export async function salvarServicoManutencao(
  input: SalvarServicoInput
) {
  const editando =
    Boolean(
      input.id
    )

  const acesso =
    await exigirPermissao(
      editando
        ? 'editar'
        : 'criar'
    )

  if (
    !input.grupo_id
  ) {
    throw new Error(
      'Selecione o sistema/grupo.'
    )
  }

  const nome =
    validarNome(
      input.nome
    )

  const tempo =
    input.tempo_padrao_minutos ==
      null
      ? null
      : Number(
          input.tempo_padrao_minutos
        )

  if (
    tempo !== null &&
    (
      !Number.isFinite(
        tempo
      ) ||
      tempo < 0
    )
  ) {
    throw new Error(
      'Tempo padrão inválido.'
    )
  }

  const payload = {
    grupo_id:
      input.grupo_id,

    nome,

    descricao:
      input.descricao
        ?.trim() ||
      null,

    tempo_padrao_minutos:
      tempo,
  }

  const supabase =
    await createClient()

  const resultado =
    editando
      ? await supabase
          .from(
            'manutencao_servicos'
          )
          .update(
            payload
          )
          .eq(
            'id',
            input.id as string
          )
      : await supabase
          .from(
            'manutencao_servicos'
          )
          .insert({
            ...payload,

            criado_por:
              acesso.userId,
          })

  if (
    resultado.error
  ) {
    erroDuplicidade(
      resultado.error.code
    )

    throw new Error(
      resultado.error.message
    )
  }

  revalidar()
}


export async function salvarCausaManutencao(
  input: SalvarCausaInput
) {
  const editando =
    Boolean(
      input.id
    )

  const acesso =
    await exigirPermissao(
      editando
        ? 'editar'
        : 'criar'
    )

  const nome =
    validarNome(
      input.nome
    )

  const payload = {
    grupo_id:
      input.grupo_id ||
      null,

    nome,

    descricao:
      input.descricao
        ?.trim() ||
      null,
  }

  const supabase =
    await createClient()

  const resultado =
    editando
      ? await supabase
          .from(
            'manutencao_causas'
          )
          .update(
            payload
          )
          .eq(
            'id',
            input.id as string
          )
      : await supabase
          .from(
            'manutencao_causas'
          )
          .insert({
            ...payload,

            criado_por:
              acesso.userId,
          })

  if (
    resultado.error
  ) {
    throw new Error(
      resultado.error.message
    )
  }

  revalidar()
}


export async function salvarAreaManutencao(
  input: SalvarAreaInput
) {
  const editando =
    Boolean(
      input.id
    )

  const acesso =
    await exigirPermissao(
      editando
        ? 'editar'
        : 'criar'
    )

  const nome =
    validarNome(
      input.nome
    )

  const payload = {
    nome,

    descricao:
      input.descricao
        ?.trim() ||
      null,
  }

  const supabase =
    await createClient()

  const resultado =
    editando
      ? await supabase
          .from(
            'manutencao_areas'
          )
          .update(
            payload
          )
          .eq(
            'id',
            input.id as string
          )
      : await supabase
          .from(
            'manutencao_areas'
          )
          .insert({
            ...payload,

            criado_por:
              acesso.userId,
          })

  if (
    resultado.error
  ) {
    erroDuplicidade(
      resultado.error.code
    )

    throw new Error(
      resultado.error.message
    )
  }

  revalidar()
}


export async function salvarOrigemManutencao(
  input: SalvarOrigemInput
) {
  const editando =
    Boolean(
      input.id
    )

  const acesso =
    await exigirPermissao(
      editando
        ? 'editar'
        : 'criar'
    )

  const nome =
    validarNome(
      input.nome
    )

  const supabase =
    await createClient()

  if (
    editando
  ) {
    const {
      error,
    } =
      await supabase
        .from(
          'manutencao_origens_os'
        )
        .update({
          nome,

          descricao:
            input.descricao
              ?.trim() ||
            null,
        })
        .eq(
          'id',
          input.id as string
        )

    if (error) {
      throw new Error(
        error.message
      )
    }
  } else {
    const codigo =
      normalizarCodigo(
        nome
      )

    if (!codigo) {
      throw new Error(
        'Não foi possível gerar o código da origem.'
      )
    }

    const {
      error,
    } =
      await supabase
        .from(
          'manutencao_origens_os'
        )
        .insert({
          codigo,

          nome,

          descricao:
            input.descricao
              ?.trim() ||
            null,

          automatico:
            false,

          criado_por:
            acesso.userId,
        })

    if (error) {
      erroDuplicidade(
        error.code
      )

      throw new Error(
        error.message
      )
    }
  }

  revalidar()
}


export async function alterarStatusCatalogoManutencao(
  tipo:
    TipoCatalogoManutencao,

  id: string,

  ativo: boolean
) {
  await exigirPermissao(
    'editar'
  )

  const supabase =
    await createClient()

  let error:
    { message: string } |
    null = null

  switch (tipo) {
    case 'grupo': {
      const result =
        await supabase
          .from(
            'manutencao_grupos'
          )
          .update({
            ativo,
          })
          .eq(
            'id',
            id
          )

      error =
        result.error

      break
    }

    case 'defeito': {
      const result =
        await supabase
          .from(
            'manutencao_defeitos'
          )
          .update({
            ativo,
          })
          .eq(
            'id',
            id
          )

      error =
        result.error

      break
    }

    case 'servico': {
      const result =
        await supabase
          .from(
            'manutencao_servicos'
          )
          .update({
            ativo,
          })
          .eq(
            'id',
            id
          )

      error =
        result.error

      break
    }

    case 'causa': {
      const result =
        await supabase
          .from(
            'manutencao_causas'
          )
          .update({
            ativo,
          })
          .eq(
            'id',
            id
          )

      error =
        result.error

      break
    }

    case 'area': {
      const result =
        await supabase
          .from(
            'manutencao_areas'
          )
          .update({
            ativo,
          })
          .eq(
            'id',
            id
          )

      error =
        result.error

      break
    }

    case 'origem': {
      const result =
        await supabase
          .from(
            'manutencao_origens_os'
          )
          .update({
            ativo,
          })
          .eq(
            'id',
            id
          )

      error =
        result.error

      break
    }
  }

  if (error) {
    throw new Error(
      error.message
    )
  }

  revalidar()
}