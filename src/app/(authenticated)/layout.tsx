import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

import { Sidebar } from '@/components/layout/Sidebar'


type PerfilUsuario = {
  nome: string
  perfil: string
}


type PermissaoModulo = {
  modulo_id: string
}


type Modulo = {
  id: string
  codigo: string
}


const FALLBACK_MODULOS:
Record<string, string[]> = {

  frota: [
    'dashboard',
    'checklist',
    'frota',
    'registro_vida',
  ],

  auditor: [
    'checklist',
    'registro_vida',
  ],

  manutencao: [
    'manutencao_cavalos',
    'registro_vida',
  ],

  gestor: [
    'dashboard',
    'checklist',
    'frota',
    'registro_vida',
  ],
}


export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode
}) {

  const supabase =
    await createClient()


  const {
    data: {
      user,
    },
  } =
    await supabase.auth.getUser()


  if (!user) {
    redirect('/login')
  }


  const {
    data:
      perfilData,
  } =
    await supabase
      .from(
        'usuarios_perfis'
      )
      .select(
        'nome, perfil'
      )
      .eq(
        'user_id',
        user.id
      )
      .single()


  const perfil =
    perfilData as
      PerfilUsuario |
      null


  const perfilOperacional =
    perfil?.perfil ===
      'motorista' ||
    perfil?.perfil ===
      'conferente'


  if (
    perfilOperacional
  ) {

    redirect('/mobile')
  }


  let modulosPermitidos:
    string[] =
    []


  if (
    perfil?.perfil ===
    'admin'
  ) {

    const {
      data:
        modulosData,
    } =
      await supabase
        .from('modulos')
        .select(
          'id, codigo'
        )
        .eq(
          'ativo',
          true
        )
        .order(
          'ordem',
          {
            ascending:
              true,
          }
        )


    modulosPermitidos =
      (
        (
          modulosData ??
          []
        ) as Modulo[]
      )
        .map(
          (
            modulo
          ) =>
            modulo.codigo
        )
  }
  else {

    const {
      data:
        permissoesData,
    } =
      await supabase
        .from(
          'usuario_modulos'
        )
        .select(
          'modulo_id'
        )
        .eq(
          'user_id',
          user.id
        )
        .eq(
          'ativo',
          true
        )
        .eq(
          'pode_visualizar',
          true
        )


    const permissoes =
      (
        permissoesData ??
        []
      ) as
        PermissaoModulo[]


    const ids =
      [
        ...new Set(
          permissoes.map(
            (
              permissao
            ) =>
              permissao
                .modulo_id
          )
        ),
      ]


    if (
      ids.length > 0
    ) {

      const {
        data:
          modulosData,
      } =
        await supabase
          .from('modulos')
          .select(
            'id, codigo'
          )
          .in(
            'id',
            ids
          )
          .eq(
            'ativo',
            true
          )
          .order(
            'ordem',
            {
              ascending:
                true,
            }
          )


      modulosPermitidos =
        (
          (
            modulosData ??
            []
          ) as Modulo[]
        )
          .map(
            (
              modulo
            ) =>
              modulo.codigo
          )
    }
  }


  if (
    modulosPermitidos
      .length === 0 &&
    perfil?.perfil &&
    FALLBACK_MODULOS[
      perfil.perfil
    ]
  ) {

    modulosPermitidos =
      FALLBACK_MODULOS[
        perfil.perfil
      ]
  }


  return (
    <div
      className="
        trz-erp-shell
        trz-r3-shell
        flex
        min-h-screen
        bg-surface-muted
      "
    >

      <Sidebar
        userName={
          perfil?.nome ||
          user.email
        }
        userPerfil={
          perfil?.perfil
        }
        allowedModules={
          modulosPermitidos
        }
      />


      <main
        className="
          trz-erp-main
          flex
          min-h-screen
          min-w-0
          flex-1
          flex-col
          bg-surface-muted
        "
      >
        {children}
      </main>

    </div>
  )
}