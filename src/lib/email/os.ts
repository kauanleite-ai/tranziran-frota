import 'server-only'

import nodemailer from 'nodemailer'

import { getAppUrl } from '@/lib/app-url'
import {
  EMAIL_SANDBOX_MESSAGE,
  emailSandboxAtivo,
} from '@/lib/email/safety'
import {
  createAdminClient,
} from '@/lib/supabase/admin'


const EVENTO_OS_CRIADA =
  'os_criada'


type ResultadoNotificacaoOS = {
  ordemId: string

  status:
    | 'enviado'
    | 'erro'
    | 'sem_destinatario'
    | 'ignorado_regra'
    | 'ja_enviado'

  destinatarios: string[]

  messageId?: string | null

  erro?: string | null
}


type OrdemRow = {
  id: string
  numero: number
  veiculo_id: string
  modulo_id: string
  checklist_id: string | null
  prioridade: string
  status: string
  bloqueia_veiculo: boolean
}


type VeiculoRow = {
  id: string
  placa: string
  codigo_frota: string | null
  empresa_id: string
  unidade_id: string | null
}


type ModuloRow = {
  id: string
  codigo: string
  nome: string
  rota_base: string | null
}


type ItemOSRow = {
  id: string
  grupo_id: string | null
  defeito_id: string | null
  observacao_abertura: string | null
  ordem: number
  metadata: unknown
}


type DestinatarioRow = {
  email: string
  tipo: 'to' | 'cc'
  empresa_id: string | null
  unidade_id: string | null
}


type NomeRow = {
  id: string
  nome: string
}


function objeto(
  valor: unknown
): Record<string, unknown> | null {

  if (
    valor &&
    typeof valor === 'object' &&
    !Array.isArray(valor)
  ) {
    return valor as Record<string, unknown>
  }

  return null
}


function escapar(
  valor: unknown
) {
  return String(
    valor ?? ''
  )
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}


function emailsDaString(
  valor?: string | null
) {
  return (
    valor ?? ''
  )
    .split(/[;,]/)
    .map(
      (email) =>
        email
          .trim()
          .toLowerCase()
    )
    .filter(Boolean)
}


function emailsUnicos(
  emails: string[]
) {
  return [
    ...new Set(
      emails
        .map(
          (email) =>
            email
              .trim()
              .toLowerCase()
        )
        .filter(Boolean)
    ),
  ]
}


function chaveEnvModulo(
  codigoModulo: string
) {
  return (
    'NOTIFICACAO_EMAILS_' +
    codigoModulo
      .toUpperCase()
      .replace(
        /[^A-Z0-9]+/g,
        '_'
      )
  )
}


function emailsFallback(
  codigoModulo: string
) {

  const chave =
    chaveEnvModulo(
      codigoModulo
    )


  const configurados =
    emailsDaString(
      process.env[chave]
    )


  if (
    configurados.length >
    0
  ) {
    return configurados
  }


  /*
    Compatibilidade com o fluxo antigo
    ja validado da Manutencao.
  */
  if (
    codigoModulo ===
    'manutencao_cavalos'
  ) {
    return emailsDaString(
      process.env
        .MANUTENCAO_EMAILS
    )
  }


  return []
}


function labelPrioridade(
  prioridade: string
) {
  const labels:
    Record<string, string> = {
      baixa: 'Baixa',
      media: 'Média',
      alta: 'Alta',
      critica: 'Crítica',
    }


  return (
    labels[prioridade] ??
    prioridade
  )
}


function rotaDoModulo(
  modulo: ModuloRow
) {

  if (
    modulo.codigo ===
    'manutencao_cavalos'
  ) {
    return '/manutencao/os'
  }


  return (
    modulo.rota_base ||
    '/dashboard'
  )
}


async function regraPermiteEmail(
  moduloId: string,
  checklistId: string | null,
  itens: ItemOSRow[]
) {

  /*
    OS manual nao depende de regra
    de checklist.
  */
  if (!checklistId) {
    return true
  }


  const itemIds =
    emailsUnicos(
      itens
        .map(
          (item) => {

            const metadata =
              objeto(
                item.metadata
              )

            const itemId =
              metadata?.item_id

            return (
              typeof itemId ===
              'string'
            )
              ? itemId
              : ''
          }
        )
    )


  if (
    itemIds.length ===
    0
  ) {
    return false
  }


  const supabase =
    createAdminClient()


  const {
    data,
    error,
  } =
    await supabase
      .from(
        'regras_roteamento'
      )
      .select('id')
      .eq(
        'modulo_id',
        moduloId
      )
      .eq(
        'resposta_gatilho',
        'nao_ok'
      )
      .eq(
        'gerar_ordem',
        true
      )
      .eq(
        'enviar_email',
        true
      )
      .eq(
        'ativo',
        true
      )
      .in(
        'item_id',
        itemIds
      )
      .limit(1)


  if (error) {
    throw new Error(
      error.message
    )
  }


  return Boolean(
    data &&
    data.length >
    0
  )
}


async function buscarDestinatarios(
  modulo: ModuloRow,
  veiculo: VeiculoRow
) {

  const supabase =
    createAdminClient()


  const {
    data,
    error,
  } =
    await supabase
      .from(
        'notificacao_destinatarios'
      )
      .select(`
        email,
        tipo,
        empresa_id,
        unidade_id
      `)
      .eq(
        'modulo_id',
        modulo.id
      )
      .eq(
        'evento',
        EVENTO_OS_CRIADA
      )
      .eq(
        'ativo',
        true
      )


  if (error) {
    throw new Error(
      error.message
    )
  }


  const linhas =
    (
      data ?? []
    ) as DestinatarioRow[]


  /*
    Uma configuracao se aplica quando:

    GLOBAL
      empresa = null
      unidade = null

    EMPRESA
      empresa correspondente
      unidade = null

    UNIDADE
      empresa correspondente ou null
      unidade correspondente
  */
  /*
    Regra operacional:
    modulo + evento determinam os destinatarios.
    Empresa e unidade do veiculo nao filtram comunicacao.
  */
  void veiculo

  const aplicaveis =
    linhas


  let para =
    emailsUnicos(
      aplicaveis
        .filter(
          (linha) =>
            linha.tipo ===
            'to'
        )
        .map(
          (linha) =>
            linha.email
        )
    )


  const cc =
    emailsUnicos(
      aplicaveis
        .filter(
          (linha) =>
            linha.tipo ===
            'cc'
        )
        .map(
          (linha) =>
            linha.email
        )
    )


  /*
    Enquanto ainda nao construimos
    Configuracoes -> Notificacoes,
    existe fallback por ENV.
  */
  if (
    para.length ===
    0
  ) {
    para =
      emailsFallback(
        modulo.codigo
      )
  }


  return {
    para:
      emailsUnicos(para),

    cc,
  }
}


async function buscarCatalogo(
  itens: ItemOSRow[]
) {

  const supabase =
    createAdminClient()


  const grupoIds =
    [
      ...new Set(
        itens
          .map(
            (item) =>
              item.grupo_id
          )
          .filter(
            (
              id
            ): id is string =>
              Boolean(id)
          )
      ),
    ]


  const defeitoIds =
    [
      ...new Set(
        itens
          .map(
            (item) =>
              item.defeito_id
          )
          .filter(
            (
              id
            ): id is string =>
              Boolean(id)
          )
      ),
    ]


  let grupos:
    NomeRow[] =
    []


  let defeitos:
    NomeRow[] =
    []


  if (
    grupoIds.length >
    0
  ) {

    const {
      data,
      error,
    } =
      await supabase
        .from(
          'manutencao_grupos'
        )
        .select(
          'id,nome'
        )
        .in(
          'id',
          grupoIds
        )


    if (error) {
      throw new Error(
        error.message
      )
    }


    grupos =
      (
        data ?? []
      ) as NomeRow[]
  }


  if (
    defeitoIds.length >
    0
  ) {

    const {
      data,
      error,
    } =
      await supabase
        .from(
          'manutencao_defeitos'
        )
        .select(
          'id,nome'
        )
        .in(
          'id',
          defeitoIds
        )


    if (error) {
      throw new Error(
        error.message
      )
    }


    defeitos =
      (
        data ?? []
      ) as NomeRow[]
  }


  return {
    grupos:
      new Map(
        grupos.map(
          (grupo) => [
            grupo.id,
            grupo.nome,
          ]
        )
      ),

    defeitos:
      new Map(
        defeitos.map(
          (defeito) => [
            defeito.id,
            defeito.nome,
          ]
        )
      ),
  }
}


async function buscarFotos(
  itens: ItemOSRow[]
) {

  const paths =
    new Set<string>()


  for (
    const item of itens
  ) {

    const metadata =
      objeto(
        item.metadata
      )


    const fotos =
      Array.isArray(
        metadata?.fotos
      )
        ? metadata.fotos
        : []


    for (
      const fotoBruta of fotos
    ) {

      const foto =
        objeto(
          fotoBruta
        )


      const path =
        foto?.storage_path


      if (
        typeof path ===
        'string' &&
        path
      ) {
        paths.add(path)
      }
    }
  }


  const supabase =
    createAdminClient()


  const fotos:
    Array<{
      path: string
      url: string
    }> =
    []


  for (
    const path of paths
  ) {

    const {
      data,
      error,
    } =
      await supabase
        .storage
        .from(
          'checklist-fotos'
        )
        .createSignedUrl(
          path,
          60 * 60 * 24 * 7
        )


    if (
      !error &&
      data?.signedUrl
    ) {
      fotos.push({
        path,
        url:
          data.signedUrl,
      })
    }
  }


  return fotos
}


function renderPneus(
  metadata: Record<
    string,
    unknown
  > | null
) {

  const pneus =
    Array.isArray(
      metadata?.pneus
    )
      ? metadata.pneus
      : []


  if (
    pneus.length ===
    0
  ) {
    return ''
  }


  const posicoes =
    pneus
      .map(
        (pneuBruto) => {

          const pneu =
            objeto(
              pneuBruto
            )


          if (!pneu) {
            return ''
          }


          let lado =
            String(
              pneu.lado ??
              ''
            )


          if (
            lado === 'E'
          ) {
            lado =
              'Lado esquerdo'
          }


          if (
            lado === 'D'
          ) {
            lado =
              'Lado direito'
          }


          const eixo =
            pneu.eixo
              ? `${pneu.eixo}º eixo`
              : ''


          const posicao =
            String(
              pneu.posicao ??
              ''
            )


          return [
            lado,
            eixo,
            posicao,
          ]
            .filter(Boolean)
            .join(' / ')
        }
      )
      .filter(Boolean)


  if (
    posicoes.length ===
    0
  ) {
    return ''
  }


  return `
    <div style="
      margin-top:6px;
      font-size:13px;
      color:#475569;
    ">
      <strong>Posição:</strong>
      ${escapar(
        posicoes.join(
          '; '
        )
      )}
    </div>
  `
}


async function notificarOSCriada(
  ordemId: string
): Promise<ResultadoNotificacaoOS> {

  const supabase =
    createAdminClient()


  try {

    const {
      data: ordemData,
      error: erroOrdem,
    } =
      await supabase
        .from(
          'ordens_trabalho'
        )
        .select(`
          id,
          numero,
          veiculo_id,
          modulo_id,
          checklist_id,
          prioridade,
          status,
          bloqueia_veiculo
        `)
        .eq(
          'id',
          ordemId
        )
        .single()


    if (
      erroOrdem ||
      !ordemData
    ) {
      throw new Error(
        erroOrdem?.message ??
        'OS não encontrada.'
      )
    }


    const ordem =
      ordemData as OrdemRow


    const [
      veiculoResult,
      moduloResult,
      itensResult,
      envioResult,
    ] =
      await Promise.all([

        supabase
          .from('veiculos')
          .select(`
            id,
            placa,
            codigo_frota,
            empresa_id,
            unidade_id
          `)
          .eq(
            'id',
            ordem.veiculo_id
          )
          .single(),

        supabase
          .from('modulos')
          .select(`
            id,
            codigo,
            nome,
            rota_base
          `)
          .eq(
            'id',
            ordem.modulo_id
          )
          .single(),

        supabase
          .from(
            'ordem_servico_itens'
          )
          .select(`
            id,
            grupo_id,
            defeito_id,
            observacao_abertura,
            ordem,
            metadata
          `)
          .eq(
            'ordem_id',
            ordem.id
          )
          .order(
            'ordem',
            {
              ascending:
                true,
            }
          ),

        supabase
          .from(
            'notificacao_envios'
          )
          .select(`
            id,
            status,
            tentativas
          `)
          .eq(
            'ordem_id',
            ordem.id
          )
          .eq(
            'evento',
            EVENTO_OS_CRIADA
          )
          .maybeSingle(),
      ])


    if (
      veiculoResult.error ||
      !veiculoResult.data
    ) {
      throw new Error(
        veiculoResult
          .error
          ?.message ??
        'Veículo não encontrado.'
      )
    }


    if (
      moduloResult.error ||
      !moduloResult.data
    ) {
      throw new Error(
        moduloResult
          .error
          ?.message ??
        'Módulo não encontrado.'
      )
    }


    if (
      itensResult.error
    ) {
      throw new Error(
        itensResult
          .error
          .message
      )
    }


    const veiculo =
      veiculoResult
        .data as VeiculoRow


    const modulo =
      moduloResult
        .data as ModuloRow


    const itens =
      (
        itensResult.data ??
        []
      ) as ItemOSRow[]


    const envioAnterior =
      envioResult.data


    /*
      IDPOTENCIA:

      Checklist/retry nao pode
      disparar o mesmo email duas vezes.
    */
    if (
      envioAnterior?.status ===
      'enviado'
    ) {

      return {
        ordemId:
          ordem.id,

        status:
          'ja_enviado',

        destinatarios:
          [],
      }
    }


    const deveEnviar =
      await regraPermiteEmail(
        ordem.modulo_id,
        ordem.checklist_id,
        itens
      )


    if (!deveEnviar) {

      await supabase
        .from(
          'notificacao_envios'
        )
        .upsert(
          {
            ordem_id:
              ordem.id,

            checklist_id:
              ordem.checklist_id,

            modulo_id:
              ordem.modulo_id,

            evento:
              EVENTO_OS_CRIADA,

            status:
              'ignorado_regra',

            erro:
              null,

            metadata: {
              motivo:
                'enviar_email desativado na regra de roteamento',
            },
          },
          {
            onConflict:
              'ordem_id,evento',
          }
        )


      return {
        ordemId:
          ordem.id,

        status:
          'ignorado_regra',

        destinatarios:
          [],
      }
    }


    const {
      para,
      cc,
    } =
      await buscarDestinatarios(
        modulo,
        veiculo
      )


    const assunto =
      `[TRZ Frota] OS #${ordem.numero} - ${modulo.nome} - ${veiculo.placa}`


    const tentativa =
      (
        envioAnterior
          ?.tentativas ??
        0
      ) + 1


    if (
      para.length ===
      0
    ) {

      await supabase
        .from(
          'notificacao_envios'
        )
        .upsert(
          {
            ordem_id:
              ordem.id,

            checklist_id:
              ordem.checklist_id,

            modulo_id:
              ordem.modulo_id,

            evento:
              EVENTO_OS_CRIADA,

            assunto,

            destinatarios:
              [],

            cc,

            status:
              'sem_destinatario',

            tentativas:
              tentativa,

            erro:
              'Nenhum destinatário configurado para o módulo e evento.',

            metadata: {
              modulo_codigo:
                modulo.codigo,

              empresa_id:
                veiculo.empresa_id,

              unidade_id:
                veiculo.unidade_id,
            },
          },
          {
            onConflict:
              'ordem_id,evento',
          }
        )


      return {
        ordemId:
          ordem.id,

        status:
          'sem_destinatario',

        destinatarios:
          [],
      }
    }


    const catalogo =
      await buscarCatalogo(
        itens
      )


    const fotos =
      await buscarFotos(
        itens
      )


    const itensHtml =
      itens.length > 0

        ? itens
            .map(
              (
                item,
                indice
              ) => {

                const grupo =
                  item.grupo_id
                    ? catalogo
                        .grupos
                        .get(
                          item.grupo_id
                        )
                    : null


                const defeito =
                  item.defeito_id
                    ? catalogo
                        .defeitos
                        .get(
                          item.defeito_id
                        )
                    : null


                const metadata =
                  objeto(
                    item.metadata
                  )


                return `
                  <div style="
                    border:1px solid #e2e8f0;
                    background:#f8fafc;
                    border-radius:8px;
                    padding:12px 14px;
                    margin:10px 0;
                  ">

                    <div style="
                      font-size:11px;
                      color:#64748b;
                      font-weight:700;
                    ">
                      ITEM ${indice + 1}
                    </div>

                    <div style="
                      font-size:15px;
                      color:#0f172a;
                      font-weight:700;
                      margin-top:2px;
                    ">
                      ${escapar(
                        grupo ??
                        'Sistema'
                      )}
                    </div>

                    <div style="
                      font-size:14px;
                      color:#b91c1c;
                      margin-top:3px;
                    ">
                      ${escapar(
                        defeito ??
                        'Não conformidade'
                      )}
                    </div>

                    ${
                      item
                        .observacao_abertura

                        ? `
                          <div style="
                            margin-top:7px;
                            font-size:13px;
                            color:#475569;
                          ">
                            <strong>Observação:</strong>
                            ${escapar(
                              item
                                .observacao_abertura
                            )}
                          </div>
                        `

                        : ''
                    }

                    ${renderPneus(
                      metadata
                    )}

                  </div>
                `
              }
            )
            .join('')

        : `
            <p style="
              color:#64748b;
            ">
              Nenhum item detalhado encontrado.
            </p>
          `


    const fotosHtml =
      fotos.length > 0

        ? `
          <div style="
            margin-top:18px;
          ">
            <strong>
              Evidências do checklist
            </strong>

            <ul>
              ${fotos
                .map(
                  (
                    foto,
                    indice
                  ) => `
                    <li style="
                      margin:5px 0;
                    ">
                      <a
                        href="${escapar(
                          foto.url
                        )}"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir foto ${indice + 1}
                      </a>
                    </li>
                  `
                )
                .join('')}
            </ul>

            <div style="
              font-size:11px;
              color:#64748b;
            ">
              Os links de evidência são temporários.
              O registro definitivo permanece no Tranziran Frota.
            </div>
          </div>
        `

        : ''


    const bloqueioHtml =
      ordem.bloqueia_veiculo

        ? `
          <div style="
            background:#fee2e2;
            color:#991b1b;
            border:1px solid #fecaca;
            border-radius:8px;
            padding:12px;
            margin:16px 0;
            font-weight:700;
          ">
            ATENÇÃO: esta OS possui indicação impeditiva/bloqueante.
          </div>
        `

        : ''


    const appUrl =
      getAppUrl()


    const linkSistema =
      `${appUrl}${rotaDoModulo(
        modulo
      )}`


    const html = `
      <div style="
        font-family:Arial,sans-serif;
        max-width:760px;
        margin:0 auto;
        color:#0f172a;
        line-height:1.45;
      ">

        <div style="
          background:#123f8d;
          color:#ffffff;
          padding:20px;
          border-radius:10px 10px 0 0;
        ">

          <div style="
            font-size:11px;
            opacity:.8;
            letter-spacing:.08em;
          ">
            TRANZIRAN FROTA
          </div>

          <div style="
            font-size:22px;
            font-weight:700;
            margin-top:4px;
          ">
            Nova Ordem de Serviço #${escapar(
              ordem.numero
            )}
          </div>

        </div>


        <div style="
          border:1px solid #e2e8f0;
          border-top:0;
          border-radius:0 0 10px 10px;
          padding:20px;
        ">

          <p>
            Uma não conformidade identificada em checklist
            gerou automaticamente uma Ordem de Serviço.
          </p>


          <table
            cellpadding="5"
            cellspacing="0"
            style="
              width:100%;
              border-collapse:collapse;
              font-size:14px;
            "
          >

            <tr>
              <td style="
                width:130px;
                color:#64748b;
              ">
                Veículo
              </td>

              <td>
                <strong>
                  ${escapar(
                    veiculo.placa
                  )}
                </strong>

                ${
                  veiculo.codigo_frota

                    ? ` / Frota ${escapar(
                        veiculo.codigo_frota
                      )}`

                    : ''
                }
              </td>
            </tr>


            <tr>
              <td style="
                color:#64748b;
              ">
                Destino
              </td>

              <td>
                <strong>
                  ${escapar(
                    modulo.nome
                  )}
                </strong>
              </td>
            </tr>


            <tr>
              <td style="
                color:#64748b;
              ">
                Prioridade
              </td>

              <td>
                ${escapar(
                  labelPrioridade(
                    ordem.prioridade
                  )
                )}
              </td>
            </tr>


            <tr>
              <td style="
                color:#64748b;
              ">
                Origem
              </td>

              <td>
                Checklist
              </td>
            </tr>

          </table>


          ${bloqueioHtml}


          <h3 style="
            margin-top:22px;
            margin-bottom:8px;
          ">
            Não conformidades identificadas
          </h3>


          ${itensHtml}

          ${fotosHtml}


          <div style="
            margin-top:24px;
          ">

            <a
              href="${escapar(
                linkSistema
              )}"
              style="
                display:inline-block;
                padding:12px 18px;
                background:#123f8d;
                color:#ffffff;
                text-decoration:none;
                border-radius:7px;
                font-weight:700;
              "
            >
              ABRIR NO TRANZIRAN FROTA
            </a>

          </div>


          <div style="
            margin-top:24px;
            border-top:1px solid #e2e8f0;
            padding-top:14px;
            color:#64748b;
            font-size:12px;
          ">

            Este e-mail faz parte do fluxo operacional
            do Tranziran Frota.

            <br />

            A tratativa, diagnóstico, serviço executado
            e conclusão devem ser registrados no sistema.

          </div>

        </div>

      </div>
    `


    if (
      emailSandboxAtivo()
    ) {
      await supabase
        .from(
          'notificacao_envios'
        )
        .upsert(
          {
            ordem_id:
              ordem.id,

            checklist_id:
              ordem.checklist_id,

            modulo_id:
              ordem.modulo_id,

            evento:
              EVENTO_OS_CRIADA,

            assunto,

            destinatarios:
              [],

            cc:
              [],

            status:
              'ignorado_regra',

            tentativas:
              tentativa,

            message_id:
              null,

            erro:
              null,

            metadata: {
              modulo_codigo:
                modulo.codigo,

              empresa_id:
                veiculo.empresa_id,

              unidade_id:
                veiculo.unidade_id,

              motivo:
                EMAIL_SANDBOX_MESSAGE,
            },
          },
          {
            onConflict:
              'ordem_id,evento',
          }
        )


      return {
        ordemId:
          ordem.id,

        status:
          'ignorado_regra',

        destinatarios:
          [],

        erro:
          EMAIL_SANDBOX_MESSAGE,
      }
    }


    /*
      Registramos a tentativa ANTES
      de conversar com o SMTP.
    */
    await supabase
      .from(
        'notificacao_envios'
      )
      .upsert(
        {
          ordem_id:
            ordem.id,

          checklist_id:
            ordem.checklist_id,

          modulo_id:
            ordem.modulo_id,

          evento:
            EVENTO_OS_CRIADA,

          assunto,

          destinatarios:
            para,

          cc,

          status:
            'pendente',

          tentativas:
            tentativa,

          message_id:
            null,

          erro:
            null,

          metadata: {
            modulo_codigo:
              modulo.codigo,

            empresa_id:
              veiculo.empresa_id,

            unidade_id:
              veiculo.unidade_id,
          },
        },
        {
          onConflict:
            'ordem_id,evento',
        }
      )


    const smtpUser =
      process.env.SMTP_USER


    const smtpPass =
      process.env.SMTP_PASS


    if (
      !smtpUser ||
      !smtpPass
    ) {
      throw new Error(
        'SMTP_USER/SMTP_PASS não configurados.'
      )
    }


    const transporter =
      nodemailer
        .createTransport({
          host:
            process.env
              .SMTP_HOST ??
            'smtp.gmail.com',

          port:
            Number(
              process.env
                .SMTP_PORT ??
              465
            ),

          secure:
            String(
              process.env
                .SMTP_SECURE ??
              'true'
            ) === 'true',

          auth: {
            user:
              smtpUser,

            pass:
              smtpPass,
          },
        })


    const resultado =
      await transporter
        .sendMail({
          from:
            process.env
              .EMAIL_FROM ??
            `Tranziran Frota <${smtpUser}>`,

          to:
            para.join(
              ', '
            ),

          cc:
            cc.length > 0
              ? cc.join(
                  ', '
                )
              : undefined,

          subject:
            assunto,

          html,
        })


    const agora =
      new Date()
        .toISOString()


    await supabase
      .from(
        'notificacao_envios'
      )
      .update({
        status:
          'enviado',

        message_id:
          resultado.messageId ??
          null,

        erro:
          null,

        enviado_em:
          agora,
      })
      .eq(
        'ordem_id',
        ordem.id
      )
      .eq(
        'evento',
        EVENTO_OS_CRIADA
      )


    /*
      O envio tambem vira um evento
      do historico da propria OS.
    */
    await supabase
      .from(
        'ordem_trabalho_historico'
      )
      .insert({
        ordem_id:
          ordem.id,

        status_anterior:
          ordem.status,

        status_novo:
          ordem.status,

        observacao:
          `E-mail de abertura enviado para ${para.join(', ')}.`,

        usuario_id:
          null,

        metadata: {
          evento:
            EVENTO_OS_CRIADA,

          message_id:
            resultado.messageId ??
            null,

          destinatarios:
            para,

          cc,
        },
      })


    return {
      ordemId:
        ordem.id,

      status:
        'enviado',

      destinatarios:
        para,

      messageId:
        resultado.messageId ??
        null,
    }

  } catch (erro) {

    const mensagem =
      erro instanceof Error
        ? erro.message
        : String(erro)


    console.error(
      `[M5.1] Falha ao enviar e-mail da OS ${ordemId}:`,
      erro
    )


    /*
      CRITICO:

      email falhar NUNCA pode
      cancelar checklist ou OS.
    */
    try {

      const {
        data: ordemErro,
      } =
        await supabase
          .from(
            'ordens_trabalho'
          )
          .select(`
            id,
            checklist_id,
            modulo_id
          `)
          .eq(
            'id',
            ordemId
          )
          .maybeSingle()


      if (ordemErro) {

        const {
          data: envioAnterior,
        } =
          await supabase
            .from(
              'notificacao_envios'
            )
            .select(
              'tentativas'
            )
            .eq(
              'ordem_id',
              ordemId
            )
            .eq(
              'evento',
              EVENTO_OS_CRIADA
            )
            .maybeSingle()


        await supabase
          .from(
            'notificacao_envios'
          )
          .upsert(
            {
              ordem_id:
                ordemErro.id,

              checklist_id:
                ordemErro
                  .checklist_id,

              modulo_id:
                ordemErro
                  .modulo_id,

              evento:
                EVENTO_OS_CRIADA,

              status:
                'erro',

              tentativas:
                envioAnterior
                  ?.tentativas ??
                1,

              erro:
                mensagem,
            },
            {
              onConflict:
                'ordem_id,evento',
            }
          )
      }

    } catch (
      erroRegistro
    ) {

      console.error(
        '[M5.1] Falha ao registrar erro da notificacao:',
        erroRegistro
      )
    }


    return {
      ordemId,

      status:
        'erro',

      destinatarios:
        [],

      erro:
        mensagem,
    }
  }
}


export async function
notificarOrdensCriadasDoChecklist(
  ordens: unknown
) {

  const lista =
    Array.isArray(
      ordens
    )
      ? ordens
      : []


  const resultados:
    ResultadoNotificacaoOS[] =
    []


  for (
    const ordemBruta of lista
  ) {

    const ordem =
      objeto(
        ordemBruta
      )


    const ordemId =
      ordem?.ordem_id


    if (
      typeof ordemId !==
      'string'
    ) {
      continue
    }


    const resultado =
      await notificarOSCriada(
        ordemId
      )


    resultados.push(
      resultado
    )
  }


  return resultados
}
