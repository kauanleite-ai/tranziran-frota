import type { FotoUploadResult } from './storage'

/** Publica o lote uma única vez; mantém os uploads concluídos se um seguinte falhar. */
export async function enviarLoteFotos(
  arquivos: readonly File[],
  fotos: readonly FotoUploadResult[],
  maxFotos: number,
  enviar: (arquivo: File) => Promise<FotoUploadResult>,
  informarErro: (mensagem: string) => void,
  publicar: (fotos: FotoUploadResult[]) => void,
): Promise<void> {
  if (fotos.length + arquivos.length > maxFotos) {
    informarErro(`Máximo de ${maxFotos} foto(s) por item.`)
    return
  }
  const novas = [...fotos]
  try {
    for (const arquivo of arquivos) {
      if (!arquivo.type.startsWith('image/')) {
        informarErro('Apenas arquivos de imagem são permitidos.')
        continue
      }
      if (arquivo.size > 15 * 1024 * 1024) {
        informarErro('Imagem muito grande (máx. 15MB).')
        continue
      }
      novas.push(await enviar(arquivo))
    }
  } catch (erro) {
    informarErro(erro instanceof Error ? erro.message : 'Erro ao enviar foto.')
  } finally {
    if (novas.length > fotos.length) publicar(novas)
  }
}
