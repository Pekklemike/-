export function assertPcmWav(file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    if (file.size < 44) return reject(new Error('檔案太小，不像有效的 WAV。'))
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('無法讀取檔案。'))
    reader.onload = () => {
      try {
        const view = new DataView(reader.result as ArrayBuffer)
        const riff = String.fromCharCode(...new Uint8Array(reader.result as ArrayBuffer, 0, 4))
        const wave = String.fromCharCode(...new Uint8Array(reader.result as ArrayBuffer, 8, 4))
        if (riff !== 'RIFF' || wave !== 'WAVE') throw new Error('目前只接受標準 PCM WAV 音頻。')
        let offset = 12
        let format = 0, bits = 0
        while (offset + 8 <= view.byteLength) {
          const id = String.fromCharCode(
            view.getUint8(offset), view.getUint8(offset + 1),
            view.getUint8(offset + 2), view.getUint8(offset + 3)
          )
          const size = view.getUint32(offset + 4, true)
          if (id === 'fmt ' && size >= 16) {
            format = view.getUint16(offset + 8, true)
            bits = view.getUint16(offset + 22, true)
          }
          if (id === 'data') break
          offset += 8 + size + (size % 2)
        }
        if (![1, 3].includes(format)) throw new Error('僅支援 PCM integer 或 IEEE float WAV。')
        if (format === 1 && ![16, 24, 32].includes(bits)) throw new Error('PCM WAV 僅支援 16、24、32-bit。')
        if (format === 3 && bits !== 32) throw new Error('Float WAV 僅支援 32-bit。')
        resolve()
      } catch (e) { reject(e) }
    }
    reader.readAsArrayBuffer(file.slice(0, Math.min(file.size, 1024 * 1024)))
  })
}

export async function decodeDuration(file: File): Promise<number> {
  const ctx = new AudioContext()
  try {
    const buffer = await file.arrayBuffer()
    const decoded = await ctx.decodeAudioData(buffer.slice(0))
    return decoded.duration
  } finally {
    await ctx.close()
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
