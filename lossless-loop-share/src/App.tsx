import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Activity, ArrowLeft, Check, Copy, Disc3, Download, FileAudio, Headphones, Link2, LoaderCircle, Pause, Play, Repeat2, Share2, SkipBack, UploadCloud, Volume2, VolumeX, Waves } from 'lucide-react'
import { isConfigured, supabase, type Track } from './supabase'
import { assertPcmWav, decodeDuration, formatBytes, formatTime } from './audio'

const MAX_BYTES = 100 * 1024 * 1024

function SetupNotice() {
  return <div className="setup"><div className="setup-icon"><Activity /></div><h2>完成雲端設定即可啟用</h2><p>請先建立 Supabase 專案，執行專案內的 <code>supabase.sql</code>，再設定環境變數。詳細步驟請看 README.md。</p></div>
}

function Home() {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  const chooseFile = (f?: File) => {
    if (!f) return
    setError(''); setCreated('')
    if (f.size > MAX_BYTES) { setError('檔案超過 100 MiB 上限。'); return }
    setFile(f)
    setTitle(f.name.replace(/\\.wav$/i, '').slice(0, 120))
  }

  const upload = async () => {
    if (!supabase || !file) return
    setBusy(true); setError('')
    let path = ''
    try {
      await assertPcmWav(file)
      const duration = await decodeDuration(file)
      const id = crypto.randomUUID()
      path = `${id}.wav`
      const { error: storageError } = await supabase.storage.from('loop-audio').upload(path, file, {
        contentType: 'audio/wav', cacheControl: '31536000', upsert: false
      })
      if (storageError) throw storageError
      const { error: dbError } = await supabase.from('tracks').insert({
        id, title: title.trim() || 'Untitled loop', storage_path: path,
        duration_seconds: duration, file_size_bytes: file.size
      })
      if (dbError) {
        await supabase.storage.from('loop-audio').remove([path])
        throw dbError
      }
      setCreated(`${window.location.origin}/track/${id}`)
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
    } catch (e: any) {
      setError(e?.message || '上傳失敗，請稍後再試。')
    } finally { setBusy(false) }
  }

  return <main className="shell">
    <header className="topbar"><Link to="/" className="brand"><span className="brand-mark"><Waves size={19}/></span> LOOPROOM</Link><span className="top-note"><span className="live-dot"/> LOSSLESS AUDIO SPACE</span></header>
    <section className="hero">
      <div className="eyebrow"><span/> BUILT FOR THE LOOP</div>
      <h1>讓聲音，<em>無縫</em>地繼續。</h1>
      <p className="hero-copy">上傳你的 WAV 音頻，建立一條分享連結。任何人打開就能聽，無需登入，也不必下載播放器。</p>
    </section>
    {!isConfigured ? <SetupNotice /> : <section className="upload-card">
      <div className="section-head"><div><div className="eyebrow muted">CREATE A SHAREABLE LOOP</div><h2>建立你的循環音頻</h2></div><div className="upload-symbol"><UploadCloud size={22}/></div></div>
      <button className={`dropzone ${file ? 'has-file' : ''}`} onClick={() => inputRef.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => {e.preventDefault(); chooseFile(e.dataTransfer.files[0])}}>
        <input ref={inputRef} type="file" accept=".wav,audio/wav" hidden onChange={e => chooseFile(e.target.files?.[0])}/>
        <span className="drop-icon">{file ? <FileAudio/> : <UploadCloud/>}</span>
        <strong>{file ? file.name : '拖放 WAV 檔案到這裡'}</strong>
        <span>{file ? `${formatBytes(file.size)} · 已選取` : '或點擊選擇檔案'}</span>
        <small>PCM WAV · 16 / 24 / 32-bit · 最大 100 MiB</small>
      </button>
      <label className="field-label" htmlFor="track-title">音頻名稱</label>
      <input id="track-title" className="text-input" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="為這段循環取個名字"/>
      {error && <div className="error">{error}</div>}
      {created ? <div className="success-panel"><div className="success-title"><Check size={17}/> 音頻已上傳，分享連結已建立</div><div className="share-url">{created}</div><div className="inline-actions"><button className="button secondary" onClick={() => navigator.clipboard.writeText(created)}><Copy size={15}/> 複製連結</button><button className="button primary" onClick={() => navigate(new URL(created).pathname)}><Play size={15}/> 開啟播放器</button></div></div> :
      <button className="button primary upload-submit" disabled={!file || busy} onClick={upload}>{busy ? <><LoaderCircle className="spin" size={17}/> 正在處理並上傳…</> : <><UploadCloud size={17}/> 上傳並建立分享連結</>}</button>}
      <div className="privacy-line"><Link2 size={14}/> 任何取得連結的人都能聆聽 · 不需要帳號</div>
    </section>}
    <section className="feature-row"><div><Repeat2/><strong>原生循環播放</strong><span>不靠計時器重新啟動</span></div><div><Disc3/><strong>保留 WAV 原檔</strong><span>不轉碼、不額外壓縮</span></div><div><Share2/><strong>一鍵分享</strong><span>獨立網址，直接開啟</span></div></section>
    <footer><span>LOOPROOM © 2026</span><span>MADE FOR THE MOMENT BETWEEN TWO BEATS</span></footer>
  </main>
}

function Player() {
  const { id } = useParams()
  const [track, setTrack] = useState<Track | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(true)
  const [volume, setVolume] = useState(0.85)
  const [duration, setDuration] = useState(0)
  const [position, setPosition] = useState(0)
  const [copied, setCopied] = useState(false)
  const [ready, setReady] = useState(false)
  const ctxRef = useRef<AudioContext | null>(null)
  const bufferRef = useRef<AudioBuffer | null>(null)
  const sourceRef = useRef<AudioBufferSourceNode | null>(null)
  const gainRef = useRef<GainNode | null>(null)
  const startedAtRef = useRef(0)
  const offsetRef = useRef(0)
  const rafRef = useRef<number>(0)
  const urlRef = useRef('')

  const stopSource = useCallback(() => {
    if (sourceRef.current) {
      try { sourceRef.current.stop() } catch {}
      sourceRef.current.disconnect()
      sourceRef.current = null
    }
    cancelAnimationFrame(rafRef.current)
  }, [])

  const startSource = useCallback(async (offset: number) => {
    const ctx = ctxRef.current, buffer = bufferRef.current
    if (!ctx || !buffer) return
    if (ctx.state === 'suspended') await ctx.resume()
    stopSource()
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    source.connect(gainRef.current!)
    source.start(0, Math.max(0, Math.min(offset, Math.max(0, buffer.duration - 0.001))))
    sourceRef.current = source
    startedAtRef.current = ctx.currentTime
    offsetRef.current = offset
    setPlaying(true)
    const tick = () => {
      if (!ctxRef.current || !bufferRef.current) return
      let p = offsetRef.current + (ctxRef.current.currentTime - startedAtRef.current)
      if (loop) p = p % buffer.duration
      else if (p >= buffer.duration) { setPosition(buffer.duration); setPlaying(false); sourceRef.current = null; return }
      setPosition(p)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [loop, stopSource])

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase || !id) { setError('雲端服務尚未設定或分享網址無效。'); setLoading(false); return }
      const { data, error: dbError } = await supabase.from('tracks').select('*').eq('id', id).maybeSingle()
      if (dbError || !data) { setError('找不到這段音頻，連結可能無效。'); setLoading(false); return }
      if (!active) return
      setTrack(data as Track)
      const { data: signedData, error: urlError } = await supabase.storage.from('loop-audio').createSignedUrl(data.storage_path, 60 * 60)
      if (urlError || !signedData) { setError('無法取得音頻檔案。'); setLoading(false); return }
      urlRef.current = signedData.signedUrl
      try {
        const response = await fetch(signedData.signedUrl)
        if (!response.ok) throw new Error('音頻下載失敗。')
        const bytes = await response.arrayBuffer()
        const ctx = new AudioContext()
        const decoded = await ctx.decodeAudioData(bytes)
        if (!active) { await ctx.close(); return }
        ctxRef.current = ctx
        bufferRef.current = decoded
        const gain = ctx.createGain()
        gain.gain.value = volume
        gain.connect(ctx.destination)
        gainRef.current = gain
        setDuration(decoded.duration)
        setReady(true)
        setLoading(false)
      } catch (e: any) { setError(e?.message || '瀏覽器無法解碼這個 WAV。'); setLoading(false) }
    }
    load()
    return () => { active = false; stopSource(); ctxRef.current?.close(); ctxRef.current = null }
  }, [id, stopSource])

  useEffect(() => { if (gainRef.current) gainRef.current.gain.setTargetAtTime(volume, ctxRef.current?.currentTime || 0, 0.015) }, [volume])
  useEffect(() => {
    if (sourceRef.current) sourceRef.current.loop = loop
  }, [loop])

  const togglePlay = async () => {
    if (!ready) return
    if (playing) {
      const p = duration && loop ? position : position
      stopSource(); offsetRef.current = p; setPosition(p); setPlaying(false)
    } else {
      let p = position
      if (!loop && p >= duration) p = 0
      await startSource(p)
    }
  }
  const seek = async (value: number) => {
    setPosition(value)
    if (playing) await startSource(value)
    else offsetRef.current = value
  }
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href)
    setCopied(true); window.setTimeout(() => setCopied(false), 1800)
  }

  return <main className="shell player-shell">
    <header className="topbar"><Link to="/" className="brand"><span className="brand-mark"><Waves size={19}/></span> LOOPROOM</Link><Link to="/" className="back-link"><ArrowLeft size={15}/> 建立新音頻</Link></header>
    <div className="player-wrap">
      {loading ? <div className="loading"><LoaderCircle className="spin" size={24}/> 正在載入音頻…</div> : error ? <div className="setup error-card"><Disc3/><h2>無法播放</h2><p>{error}</p><Link to="/" className="button secondary">返回首頁</Link></div> : track && <>
        <div className="player-kicker"><span className="live-dot"/> SHARED AUDIO</div>
        <div className="record-art"><div className="record-ring ring-one"/><div className="record-ring ring-two"/><div className="record-center"><Waves size={30}/></div><div className="record-label">LR · WAV</div></div>
        <div className="track-heading"><div className="eyebrow muted">NOW PLAYING</div><h1>{track.title}</h1><p>LOSSLESS WAV · {formatBytes(track.file_size_bytes)}</p></div>
        <div className="player-panel">
          <div className="progress-times"><span>{formatTime(position)}</span><span>{formatTime(duration)}</span></div>
          <input aria-label="播放進度" className="progress" type="range" min="0" max={duration || 1} step="0.01" value={Math.min(position, duration || 0)} onChange={e => seek(Number(e.target.value))} style={{'--progress': `${duration ? position / duration * 100 : 0}%`} as React.CSSProperties}/>
          <div className="transport">
            <button className={`icon-button loop-button ${loop ? 'active' : ''}`} title="切換循環播放" onClick={() => setLoop(v => !v)}><Repeat2 size={19}/></button>
            <button className="icon-button" title="回到開頭" onClick={() => seek(0)}><SkipBack size={20}/></button>
            <button className="play-button" onClick={togglePlay} disabled={!ready}>{playing ? <Pause fill="currentColor" size={23}/> : <Play fill="currentColor" size={23}/>}</button>
            <button className="icon-button" title="重新播放" onClick={() => { seek(0); if (!playing) startSource(0) }}><SkipBack className="flip" size={20}/></button>
            <button className="icon-button" title="分享連結" onClick={copyLink}>{copied ? <Check size={19}/> : <Share2 size={19}/>}</button>
          </div>
          <div className="player-bottom"><div className="volume-control">{volume === 0 ? <VolumeX size={16}/> : <Volume2 size={16}/>}<input aria-label="音量" type="range" min="0" max="1" step="0.01" value={volume} onChange={e => setVolume(Number(e.target.value))}/></div><span className={loop ? 'loop-status' : 'loop-status off'}><span/> {loop ? '循環播放中' : '單次播放'}</span></div>
        </div>
        <button className="share-wide" onClick={copyLink}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? '已複製分享連結' : '複製分享連結'}</button>
        <div className="player-footnote"><Headphones size={14}/> 使用 Web Audio 原生循環播放 · 原始 WAV 不轉碼</div>
      </>}
    </div>
    <footer><span>LOOPROOM © 2026</span><span>KEEP THE SOUND GOING</span></footer>
  </main>
}

export default function App() {
  return <Routes><Route path="/" element={<Home/>}/><Route path="/track/:id" element={<Player/>}/></Routes>
}
