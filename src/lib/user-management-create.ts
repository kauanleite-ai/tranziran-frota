export async function createWithAuthCompensation<T>(operations: {
  createAuth: () => Promise<string>
  createPublic: (userId: string) => Promise<T>
  deleteAuth: (userId: string) => Promise<void>
}): Promise<T> {
  const userId = await operations.createAuth()
  try {
    return await operations.createPublic(userId)
  } catch {
    try {
      await operations.deleteAuth(userId)
    } catch {
      throw new Error('Falha no cadastro e na compensação do Auth. Intervenção administrativa necessária.')
    }
    throw new Error('Cadastro não concluído; usuário Auth recém-criado foi removido.')
  }
}
