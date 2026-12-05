import { describe, expect, it, vi } from 'vitest'
import { enviarLoteFotos } from '../src/lib/foto-upload-lote'

const arquivo = (nome: string, type = 'image/jpeg', size = 100) => ({ name: nome, type, size } as File)
const foto = (nome: string) => ({ storage_path: `teste/${nome}`, nome_original: nome, tamanho_bytes: 100, mime_type: 'image/jpeg' })
const consumidores = [
  ['item mobile com várias evidências', 4], ['item mobile de foto única', 1],
  ['item desktop', 3], ['item desktop de foto única', 1], ['fotos-base', 1],
  ['custódia retorno', 3], ['custódia transferência', 3], ['avarias', 3],
  ['auditoria', 3], ['auditoria de confirmação', 1], ['ocorrência', 3],
] as const

describe('FotoUpload: contrato compartilhado de envio em lote', () => {
  it.each(consumidores)('%s: publica todas as fotos uma única vez, inclusive as existentes', async (_consumidor, limite) => {
    const publicar = vi.fn()
    const erro = vi.fn()
    const inicial = limite > 1 ? [foto('anterior.jpg')] : []
    const arquivos = Array.from({ length: limite - inicial.length }, (_, i) => arquivo(`${i}.jpg`))
    await enviarLoteFotos(arquivos, inicial, limite,
      async (f) => foto(f.name), erro, publicar)
    expect(publicar).toHaveBeenCalledTimes(1)
    expect(publicar).toHaveBeenCalledWith([...inicial, ...arquivos.map((f) => foto(f.name))])
    expect(inicial).toHaveLength(limite > 1 ? 1 : 0)
    expect(erro).not.toHaveBeenCalled()
  })
  it('preserva sucesso parcial e permite acrescentar a foto restante em nova tentativa', async () => {
    const publicar = vi.fn()
    const erro = vi.fn()
    await enviarLoteFotos([arquivo('a.jpg'), arquivo('b.jpg'), arquivo('c.jpg')], [], 3,
      async (f) => { if (f.name === 'b.jpg') throw new Error('rede indisponível'); return foto(f.name) }, erro, publicar)
    expect(erro).toHaveBeenCalledWith('rede indisponível')
    expect(publicar).toHaveBeenCalledTimes(1)
    expect(publicar).toHaveBeenCalledWith([foto('a.jpg')])
    const repetir = vi.fn()
    await enviarLoteFotos([arquivo('b.jpg'), arquivo('c.jpg')], [foto('a.jpg')], 3,
      async (f) => foto(f.name), erro, repetir)
    expect(repetir).toHaveBeenCalledTimes(1)
    expect(repetir).toHaveBeenCalledWith([foto('a.jpg'), foto('b.jpg'), foto('c.jpg')])
  })
  it('não envia nem publica quando excede o limite', async () => {
    const enviar = vi.fn(async (f: File) => foto(f.name))
    const erro = vi.fn()
    const publicar = vi.fn()
    await enviarLoteFotos([arquivo('a.jpg'), arquivo('b.jpg')], [foto('existente.jpg')], 2, enviar, erro, publicar)
    expect(enviar).not.toHaveBeenCalled()
    expect(publicar).not.toHaveBeenCalled()
    expect(erro).toHaveBeenCalledWith('Máximo de 2 foto(s) por item.')
  })
  it('ignora arquivos inválidos e mantém imagens válidas', async () => {
    const enviar = vi.fn(async (f: File) => foto(f.name))
    const erro = vi.fn()
    const publicar = vi.fn()
    await enviarLoteFotos([arquivo('texto.txt', 'text/plain'), arquivo('grande.jpg', 'image/jpeg', 16 * 1024 * 1024), arquivo('a.jpg')], [], 3, enviar, erro, publicar)
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(erro).toHaveBeenCalledTimes(2)
    expect(publicar).toHaveBeenCalledTimes(1)
    expect(publicar).toHaveBeenCalledWith([foto('a.jpg')])
  })
  it('não altera a lista quando nenhum upload é concluído', async () => {
    const publicar = vi.fn()
    await enviarLoteFotos([arquivo('a.jpg')], [foto('anterior.jpg')], 3,
      async () => { throw new Error('falha') }, vi.fn(), publicar)
    expect(publicar).not.toHaveBeenCalled()
  })
})
