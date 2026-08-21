import type {
  FotoUploadResult,
} from '@/lib/storage'


export const PERFIS_COM_MAPA_AVARIAS = [
  'veiculo_leve_gol',
  'veiculo_leve_fiorino',
] as const


export type PerfilMapaAvarias =
  typeof PERFIS_COM_MAPA_AVARIAS[number]


export const ZONAS_AVARIA_VISUAL = [
  {
    codigo:
      'dianteira',
    nome:
      'Dianteira',
  },
  {
    codigo:
      'lateral_esquerda_dianteira',
    nome:
      'Lateral esquerda dianteira',
  },
  {
    codigo:
      'lateral_direita_dianteira',
    nome:
      'Lateral direita dianteira',
  },
  {
    codigo:
      'lateral_esquerda_traseira',
    nome:
      'Lateral esquerda traseira',
  },
  {
    codigo:
      'lateral_direita_traseira',
    nome:
      'Lateral direita traseira',
  },
  {
    codigo:
      'traseira',
    nome:
      'Traseira',
  },
  {
    codigo:
      'teto',
    nome:
      'Teto',
  },
  {
    codigo:
      'vidros',
    nome:
      'Vidros',
  },
] as const


export type ZonaAvariaVisual =
  typeof ZONAS_AVARIA_VISUAL[number]['codigo']


export const TIPOS_AVARIA_VISUAL = [
  {
    codigo:
      'amassado',
    nome:
      'Amassado',
  },
  {
    codigo:
      'risco',
    nome:
      'Risco',
  },
  {
    codigo:
      'trinca',
    nome:
      'Trinca',
  },
  {
    codigo:
      'quebrado',
    nome:
      'Quebrado',
  },
  {
    codigo:
      'pintura',
    nome:
      'Pintura',
  },
  {
    codigo:
      'outro',
    nome:
      'Outro',
  },
] as const


export type TipoAvariaVisual =
  typeof TIPOS_AVARIA_VISUAL[number]['codigo']


export type AvariaVisualEdicao = {
  local_id: string

  zona_codigo:
    ZonaAvariaVisual

  zona_nome: string

  tipo_avaria:
    TipoAvariaVisual |
    ''

  descricao: string

  fotos:
    FotoUploadResult[]
}


export type AvariasVisuaisEstado = {
  modo:
    | 'nao_informado'
    | 'sem_avarias'
    | 'com_avarias'

  avarias:
    AvariaVisualEdicao[]
}


export type AvariaVisualPayload = {
  zona_codigo:
    ZonaAvariaVisual

  tipo_avaria:
    TipoAvariaVisual

  descricao: string

  fotos: Array<{
    storage_path: string
    nome_original: string
    tamanho_bytes: number
    mime_type: string
  }>
}


export type AvariasVisuaisPayload = {
  possui_avarias: boolean

  avarias:
    AvariaVisualPayload[]
}


export function perfilPossuiMapaAvarias(
  perfilCodigo:
    string |
    null |
    undefined
): perfilCodigo is PerfilMapaAvarias {
  return (
    perfilCodigo ===
      'veiculo_leve_gol' ||
    perfilCodigo ===
      'veiculo_leve_fiorino'
  )
}


export function criarEstadoAvarias():
AvariasVisuaisEstado {
  return {
    modo:
      'nao_informado',

    avarias:
      [],
  }
}


export function prepararAvariasPayload(
  estado:
    AvariasVisuaisEstado
): AvariasVisuaisPayload {
  if (
    estado.modo ===
    'nao_informado'
  ) {
    throw new Error(
      'Confirme o mapa visual de avarias antes de finalizar.'
    )
  }


  if (
    estado.modo ===
    'sem_avarias'
  ) {
    if (
      estado.avarias.length >
      0
    ) {
      throw new Error(
        'O mapa está marcado sem avarias, mas possui registros adicionados.'
      )
    }


    return {
      possui_avarias:
        false,

      avarias:
        [],
    }
  }


  if (
    estado.avarias.length ===
    0
  ) {
    throw new Error(
      'Selecione ao menos uma região do veículo para registrar a avaria.'
    )
  }


  const avarias =
    estado.avarias.map(
      (avaria) => {
        if (
          !avaria.tipo_avaria
        ) {
          throw new Error(
            `Informe o tipo da avaria em ${avaria.zona_nome}.`
          )
        }


        if (
          avaria
            .descricao
            .trim()
            .length < 3
        ) {
          throw new Error(
            `Descreva a avaria em ${avaria.zona_nome}.`
          )
        }


        if (
          avaria.fotos.length <
            1 ||
          avaria.fotos.length >
            3
        ) {
          throw new Error(
            `A avaria em ${avaria.zona_nome} exige de 1 a 3 fotos.`
          )
        }


        return {
          zona_codigo:
            avaria.zona_codigo,

          tipo_avaria:
            avaria.tipo_avaria,

          descricao:
            avaria
              .descricao
              .trim(),

          fotos:
            avaria.fotos.map(
              (foto) => ({
                storage_path:
                  foto.storage_path,

                nome_original:
                  foto.nome_original,

                tamanho_bytes:
                  foto.tamanho_bytes,

                mime_type:
                  foto.mime_type,
              })
            ),
        }
      }
    )


  return {
    possui_avarias:
      true,

    avarias,
  }
}