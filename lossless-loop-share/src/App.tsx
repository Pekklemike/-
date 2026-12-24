import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent, ReactNode } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useLocation } from 'react-router-dom'
import { Activity, ArrowLeft, Check, Copy, Disc3, FileAudio, Folder, FolderPlus, Headphones, Link2, LoaderCircle, LogOut, Music2, Pause, Play, Plus, Repeat2, Share2, Trash2, UploadCloud, Volume2, VolumeX, Waves, Pencil, LockKeyhole, Globe2 } from 'lucide-react'
import { isConfigured, supabase, type Project, type Track } from './supabase'
import { assertPcmWav, decodeDuration, formatBytes, formatTime } from './audio'

const MAX_BYTES = 100 * 1024 * 1024
const errText = (e: any) => e?.message || '操作失敗，請稍後再試。'

function Header({ right }: { right?: ReactNode }) {
  return <header className="topbar"><Link to="/" className="brand"><span className="brand-mark"><Waves size={19}/></span> LOOPROOM</Link>{right || <span className="top-note"><span className="live-dot"/> PRIVATE AUDIO LIBRARY</span>}</header>
}

function AuthPanel() {
  const [mode, setMode] = useState<'login'|'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const submit = async () => {
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
        if (error) throw error
        setMessage(data.session ? '帳號建立成功，正在開啟 Library…' : '帳號已建立。如果 Supabase 仍要求驗證，請先檢查 Email Confirmation 設定。')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
    } catch (e) { setError(errText(e)) } finally { setBusy(false) }
  }
  return <section className="auth-card">
    <div className="auth-icon"><LockKeyhole size={22}/></div><div className="eyebrow muted">YOUR PRIVATE SPACE</div>
    <h2>{mode === 'login' ? '登入你的 Library' : '建立 Looproom 帳號'}</h2>
    <p className="muted-copy">只有登入你的帳號，才能管理音樂、Project 和分享設定。</p>
    <label className="field-label" htmlFor="auth-email">Email</label><input id="auth-email" className="text-input" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
    <label className="field-label" htmlFor="auth-password">密碼</label><input id="auth-password" className="text-input" type="password" autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="至少 6 個字元" onKeyDown={e=>e.key==='Enter'&&submit()}/>
    {error && <div className="error">{error}</div>}{message && <div className="success-panel">{message}</div>}
    <button className="button primary upload-submit" disabled={busy || !email || password.length<6} onClick={submit}>{busy?<LoaderCircle className="spin" size={17}/>:null}{mode==='login'?'登入':'建立帳號'}</button>
    <button className="text-action" onClick={()=>{setMode(mode==='login'?'signup':'login');setError('');setMessage('')}}>{mode==='login'?'還沒有帳號？建立帳號':'已經有帳號？返回登入'}</button>
  </section>
}

function Library() {
  const [sessionReady, setSessionReady] = useState(false)
  const [userEmail, setUserEmail] = useState('')
  const [projects, setProjects] = useState<Project[]>([])
  const [tracks, setTracks] = useState<Track[]>([])
  const [selected, setSelected] = useState('')
  const [projectName, setProjectName] = useState('')
  const [renaming, setRenaming] = useState('')
  const [renameValue, setRenameValue] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const userIdRef = useRef('')
  const selectedProject = projects.find(p=>p.id===selected)
  const addFiles = (incoming: File[]) => {
    const wavs = incoming.filter(file => /\.wav$/i.test(file.name) || file.type === 'audio/wav' || file.type === 'audio/x-wav')
    const rejected = incoming.length - wavs.length
    setFiles(current => {
      const merged = [...current, ...wavs]
      const seen = new Set<string>()
      return merged.filter(file => { const key = `${file.name}:${file.size}:${file.lastModified}`; if (seen.has(key)) return false; seen.add(key); return true })
    })
    if (rejected) setError(`已略過 ${rejected} 個非 WAV 檔案；目前只接受 WAV。`)
    else setError('')
  }
  const onDropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault(); setIsDragging(false)
    if (event.dataTransfer.files?.length) addFiles(Array.from(event.dataTransfer.files))
  }

  const load = useCallback(async (uid: string) => {
    if (!supabase) return
    const [{data: ps,error: pe},{data: ts,error: te}] = await Promise.all([
      supabase.from('projects').select('*').eq('owner_id',uid).order('created_at',{ascending:false}),
      supabase.from('tracks').select('*').eq('owner_id',uid).order('created_at',{ascending:false})
    ])
    if (pe || te) throw pe || te
    const p = (ps||[]) as Project[], t = (ts||[]) as Track[]
    setProjects(p); setTracks(t)
    setSelected(current => p.some(x=>x.id===current) ? current : p[0]?.id || '')
  },[])

  useEffect(()=>{
    if (!supabase) { setSessionReady(true); return }
    let alive=true
    supabase.auth.getSession().then(async ({data})=>{
      if (!alive) return
      const user=data.session?.user
      if (user) { userIdRef.current=user.id; setUserEmail(user.email||''); try { await load(user.id) } catch(e){setError(errText(e))} }
      setSessionReady(true)
    })
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      if (!alive) return
      const user=session?.user
      if (user) { userIdRef.current=user.id; setUserEmail(user.email||''); window.setTimeout(()=>load(user.id).catch(e=>setError(errText(e))),0) }
      else { userIdRef.current=''; setUserEmail(''); setProjects([]); setTracks([]) }
    })
    return ()=>{alive=false;subscription.unsubscribe()}
  },[load])

  const createProject = async () => {
    if (!supabase || !userIdRef.current) return
    const name=projectName.trim()
    if (!name) return
    setBusy(true);setError('')
    try {
      const {data,error}=await supabase.from('projects').insert({owner_id:userIdRef.current,name}).select().single()
      if(error) throw error
      setProjects(p=>[data as Project,...p]);setSelected(data.id);setProjectName('');setNotice('Project 已建立。')
    } catch(e){setError(errText(e))} finally{setBusy(false)}
  }

  const uploadFiles = async () => {
    if (!supabase || !selectedProject || !files.length) return
    setBusy(true);setError('');setNotice('')
    try {
      for (const file of files) {
        if (file.size>MAX_BYTES) throw new Error(`${file.name} 超過 100 MiB 上限。`)
        await assertPcmWav(file)
        const duration=await decodeDuration(file)
        const id=crypto.randomUUID(), path=`${userIdRef.current}/${id}.wav`
        const {error: se}=await supabase.storage.from('loop-audio').upload(path,file,{contentType:'audio/wav',cacheControl:'31536000',upsert:false})
        if(se) throw se
        const {error: de}=await supabase.from('tracks').insert({id,owner_id:userIdRef.current,project_id:selectedProject.id,title:file.name.replace(/\.wav$/i,'').slice(0,120)||'Untitled',storage_path:path,duration_seconds:duration,file_size_bytes:file.size})
        if(de){await supabase.storage.from('loop-audio').remove([path]);throw de}
      }
      setNotice(`成功上傳 ${files.length} 個 WAV 檔案。`);setFiles([]);if(inputRef.current)inputRef.current.value='';await load(userIdRef.current)
    } catch(e){setError(errText(e));await load(userIdRef.current).catch(()=>{})} finally{setBusy(false)}
  }

  const updateProject = async (p:Project, patch:Partial<Project>) => {
    if(!supabase)return
    const {data,error}=await supabase.from('projects').update(patch).eq('id',p.id).select().single()
    if(error){setError(errText(error));return}
    setProjects(old=>old.map(x=>x.id===p.id?data as Project:x))
  }
  const deleteProject = async (p:Project) => {
    if(!supabase || !confirm(`確定刪除「${p.name}」及其中所有音軌？此操作無法復原。`))return
    setBusy(true);setError('')
    try{
      const owned=tracks.filter(t=>t.project_id===p.id)
      if(owned.length) {const {error: se}=await supabase.storage.from('loop-audio').remove(owned.map(t=>t.storage_path));if(se)throw se}
      const {error}=await supabase.from('projects').delete().eq('id',p.id);if(error)throw error
      setProjects(old=>old.filter(x=>x.id!==p.id));setTracks(old=>old.filter(x=>x.project_id!==p.id));setSelected('')
    }catch(e){setError(errText(e))}finally{setBusy(false)}
  }
  const deleteTrack = async (t:Track) => {
    if(!supabase || !confirm(`確定刪除「${t.title}」？`))return
    setBusy(true)
    try{const {error:se}=await supabase.storage.from('loop-audio').remove([t.storage_path]);if(se)throw se;const {error}=await supabase.from('tracks').delete().eq('id',t.id);if(error)throw error;setTracks(old=>old.filter(x=>x.id!==t.id))}catch(e){setError(errText(e))}finally{setBusy(false)}
  }
  const renameTrack = async (t:Track) => {
    if(!supabase || !renameValue.trim())return
    const {error}=await supabase.from('tracks').update({title:renameValue.trim().slice(0,120)}).eq('id',t.id)
    if(error){setError(errText(error));return}
    setTracks(old=>old.map(x=>x.id===t.id?{...x,title:renameValue.trim().slice(0,120)}:x));setRenaming('')
  }
  const shareUrl = selectedProject ? `${location.origin}/project/${selectedProject.share_token}` : ''
  const copy = async (url:string) => {await navigator.clipboard.writeText(url);setNotice('分享連結已複製。')}

  if(!isConfigured)return <main className="shell"><Header/><SetupNotice/></main>
  if(!sessionReady)return <main className="shell"><Header/><div className="loading"><LoaderCircle className="spin"/> 正在連線…</div></main>
  if(!userEmail)return <main className="shell"><Header/><section className="hero compact"><div className="eyebrow"><span/> YOUR SOUND, YOUR SPACE</div><h1>你的音樂，<em>由你掌握。</em></h1><p className="hero-copy">建立私人音樂庫，再選擇想分享的 Project。訪客只會看到你開放分享的內容。</p></section><AuthPanel/><footer><span>LOOPROOM © 2026</span><span>PRIVATE BY DEFAULT</span></footer></main>

  const currentTracks=tracks.filter(t=>t.project_id===selected)
  return <main className="shell library-shell">
    <Header right={<div className="account"><span>{userEmail}</span><button className="icon-button" title="登出" onClick={()=>supabase?.auth.signOut()}><LogOut size={17}/></button></div>}/>
    <section className="library-heading"><div><div className="eyebrow"><span/> PRIVATE LIBRARY</div><h1>你的聲音，<em>井然有序。</em></h1><p>只有你能管理。想分享時，再開啟指定 Project 的連結。</p></div><div className="library-count"><strong>{tracks.length}</strong><span>TRACKS</span></div></section>
    {error&&<div className="error">{error}</div>}{notice&&<div className="notice"><Check size={15}/>{notice}</div>}
    <div className="library-grid">
      <aside className="project-sidebar"><div className="sidebar-title"><span>PROJECTS</span><span>{projects.length}</span></div>
        {projects.map(p=><button key={p.id} className={`project-nav ${selected===p.id?'active':''}`} onClick={()=>setSelected(p.id)}><Folder size={17}/><span>{p.name}</span>{p.is_shared?<Globe2 size={14}/>:<LockKeyhole size={13}/>}</button>)}
        <div className="new-project"><input className="text-input" value={projectName} onChange={e=>setProjectName(e.target.value)} placeholder="新 Project 名稱" maxLength={120} onKeyDown={e=>e.key==='Enter'&&createProject()}/><button className="button secondary" disabled={!projectName.trim()||busy} onClick={createProject}><FolderPlus size={16}/> 建立</button></div>
        {!projects.length&&<p className="empty-hint">建立第一個 Project，開始整理你的 WAV。</p>}
      </aside>
      <section className="library-main">
        {!selectedProject?<div className="empty-state"><FolderPlus size={30}/><h2>建立你的第一個 Project</h2><p>Project 可以整理不同主題的音樂，也能獨立產生分享連結。</p></div>:<>
          <div className="project-top"><div><div className="eyebrow muted">YOUR PROJECT</div><h2>{selectedProject.name}</h2><span className="project-privacy">{selectedProject.is_shared?<><Globe2 size={13}/> 已開啟分享</>:<><LockKeyhole size={13}/> 私人 · 只有你可見</>}</span></div><div className="project-actions"><button className="button secondary" onClick={()=>{setRenaming(selectedProject.id);setRenameValue(selectedProject.name)}}><Pencil size={14}/> 改名</button><button className="button secondary danger-button" onClick={()=>deleteProject(selectedProject)}><Trash2 size={14}/></button></div></div>
          {renaming===selectedProject.id&&<div className="rename-row"><input className="text-input" value={renameValue} onChange={e=>setRenameValue(e.target.value)} maxLength={120}/><button className="button primary" onClick={()=>{updateProject(selectedProject,{name:renameValue.trim()});setRenaming('')}}>儲存</button><button className="button secondary" onClick={()=>setRenaming('')}>取消</button></div>}
          <div className="share-box"><div className="share-copy"><strong>Project 分享</strong><span>{selectedProject.is_shared?'任何持有連結的人都能聆聽此 Project。':'目前只有你能存取。開啟分享後，訪客可免登入聆聽。'}</span></div><label className="switch"><input type="checkbox" checked={selectedProject.is_shared} onChange={e=>updateProject(selectedProject,{is_shared:e.target.checked})}/><span/></label>
            {selectedProject.is_shared&&<div className="share-link-row"><code>{shareUrl}</code><button className="button primary" onClick={()=>copy(shareUrl)}><Copy size={14}/> 複製連結</button></div>}
          </div>
          <div className="tracks-head"><div><h3>音軌 <span>{currentTracks.length}</span></h3><p>PCM WAV · 原始檔案保留</p></div><button className="button secondary" onClick={()=>inputRef.current?.click()}><Plus size={16}/> 加入音檔</button></div>
          <input ref={inputRef} type="file" accept=".wav,audio/wav" multiple hidden onChange={e=>{addFiles(Array.from(e.target.files||[]));e.currentTarget.value=''}}/>
          <div className={`dropzone ${isDragging?'dragging':''}`} onDragEnter={e=>{e.preventDefault();setIsDragging(true)}} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';setIsDragging(true)}} onDragLeave={e=>{e.preventDefault();if(!e.currentTarget.contains(e.relatedTarget as Node))setIsDragging(false)}} onDrop={onDropFiles} onClick={()=>inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inputRef.current?.click()}}}>
            <span className="dropzone-icon"><UploadCloud size={22}/></span><strong>{isDragging?'放開滑鼠即可加入 WAV':'將 WAV 音檔拖曳到這裡'}</strong><span>也可以點擊選取檔案 · 支援一次加入多個檔案 · 單檔上限 100 MiB</span>
          </div>
          {files.length>0&&<div className="upload-queue"><div><strong>準備上傳 {files.length} 個檔案</strong><span>{files.map(f=>f.name).join('、')}</span></div><button className="button primary" disabled={busy} onClick={uploadFiles}>{busy?<LoaderCircle className="spin" size={15}/>:<UploadCloud size={15}/>} 開始上傳</button><button className="text-action" onClick={()=>{setFiles([]);if(inputRef.current)inputRef.current.value=''}}>取消</button></div>}
          {currentTracks.length?<div className="track-list">{currentTracks.map((t,i)=><div className="track-row" key={t.id}><div className="track-number">{String(i+1).padStart(2,'0')}</div><div className="track-icon"><Music2 size={17}/></div><div className="track-info">{renaming===t.id?<input className="text-input inline-rename" value={renameValue} onChange={e=>setRenameValue(e.target.value)} onKeyDown={e=>e.key==='Enter'&&renameTrack(t)}/>:<strong>{t.title}</strong>}<span>{formatTime(t.duration_seconds)} · {formatBytes(t.file_size_bytes)}</span></div>{renaming===t.id?<button className="icon-button" onClick={()=>renameTrack(t)}><Check size={16}/></button>:<><Link to={`/track/${t.id}`} className="icon-button" title="播放"><Play size={16}/></Link><button className="icon-button" title="重新命名" onClick={()=>{setRenaming(t.id);setRenameValue(t.title)}}><Pencil size={15}/></button><button className="icon-button danger-button" title="刪除音軌" onClick={()=>deleteTrack(t)}><Trash2 size={15}/></button></>}</div>)}</div>:<div className="empty-tracks"><FileAudio size={26}/><strong>這個 Project 還沒有音檔</strong><span>拖曳 WAV 到上方區域，或選取多個檔案批次加入。</span><button className="button secondary" onClick={()=>inputRef.current?.click()}><UploadCloud size={15}/> 選取 WAV 檔案</button></div>}
        </>}
      </section>
    </div>
    <footer><span>LOOPROOM © 2026</span><span>PRIVATE BY DEFAULT · SHARE WHEN YOU CHOOSE</span></footer>
  </main>
}

function SetupNotice() { return <div className="setup"><div className="setup-icon"><Activity/></div><h2>完成雲端設定即可啟用</h2><p>請先在 Supabase 執行新版 <code>supabase.sql</code>，並確認 Cloudflare 的環境變數仍然正確。</p></div> }

function Player({ publicMode=false }: {publicMode?:boolean}) {
  const {id}=useParams()
  const routeLocation=useLocation()
  const requestedReturn=new URLSearchParams(routeLocation.search).get('from') || ''
  const returnTo=/^\/project\/[A-Za-z0-9_-]+$/.test(requestedReturn) ? requestedReturn : '/'
  const isSharedTrack=returnTo.startsWith('/project/')
  const returnLabel=isSharedTrack ? '返回分享頁' : '我的 Library'
  const [track,setTrack]=useState<Track|null>(null)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [playing,setPlaying]=useState(false)
  const [loop,setLoop]=useState(true)
  const [volume,setVolume]=useState(.85)
  const [duration,setDuration]=useState(0)
  const [position,setPosition]=useState(0)
  const [copied,setCopied]=useState(false)
  const [ready,setReady]=useState(false)
  const ctxRef=useRef<AudioContext|null>(null),bufferRef=useRef<AudioBuffer|null>(null),sourceRef=useRef<AudioBufferSourceNode|null>(null),gainRef=useRef<GainNode|null>(null)
  const startedAtRef=useRef(0),offsetRef=useRef(0),rafRef=useRef(0)
  const stopSource=useCallback(()=>{if(sourceRef.current){try{sourceRef.current.stop()}catch{}sourceRef.current.disconnect();sourceRef.current=null}cancelAnimationFrame(rafRef.current)},[])
  const startSource=useCallback(async(offset:number)=>{const ctx=ctxRef.current,buffer=bufferRef.current;if(!ctx||!buffer)return;if(ctx.state==='suspended')await ctx.resume();stopSource();const source=ctx.createBufferSource();source.buffer=buffer;source.loop=loop;source.connect(gainRef.current!);source.start(0,Math.max(0,Math.min(offset,Math.max(0,buffer.duration-.001))));sourceRef.current=source;startedAtRef.current=ctx.currentTime;offsetRef.current=offset;setPlaying(true);const tick=()=>{if(!ctxRef.current||!bufferRef.current)return;let p=offsetRef.current+(ctxRef.current.currentTime-startedAtRef.current);if(loop)p%=buffer.duration;else if(p>=buffer.duration){setPosition(buffer.duration);setPlaying(false);sourceRef.current=null;return}setPosition(p);rafRef.current=requestAnimationFrame(tick)};rafRef.current=requestAnimationFrame(tick)},[loop,stopSource])
  useEffect(()=>{let active=true;async function load(){if(!supabase||!id){setError('網址無效或雲端服務尚未設定。');setLoading(false);return}const {data,error:dbError}=await supabase.from('tracks').select('*').eq('id',id).maybeSingle();if(dbError||!data){setError('找不到音檔，或這個 Project 尚未開放分享。');setLoading(false);return}if(!active)return;setTrack(data as Track);const {data:signed,error:urlError}=await supabase.storage.from('loop-audio').createSignedUrl(data.storage_path,300);if(urlError||!signed){setError('無法取得音檔，請確認分享權限。');setLoading(false);return}try{const response=await fetch(signed.signedUrl);if(!response.ok)throw new Error('音檔下載失敗。');const ctx=new AudioContext(),decoded=await ctx.decodeAudioData(await response.arrayBuffer());if(!active){await ctx.close();return}ctxRef.current=ctx;bufferRef.current=decoded;const gain=ctx.createGain();gain.gain.value=volume;gain.connect(ctx.destination);gainRef.current=gain;setDuration(decoded.duration);setReady(true);setLoading(false)}catch(e){setError(errText(e));setLoading(false)}}load();return()=>{active=false;stopSource();ctxRef.current?.close();ctxRef.current=null}},[id,stopSource])
  useEffect(()=>{if(gainRef.current)gainRef.current.gain.setTargetAtTime(volume,ctxRef.current?.currentTime||0,.015)},[volume])
  useEffect(()=>{if(sourceRef.current)sourceRef.current.loop=loop},[loop])
  const seek=async(v:number)=>{setPosition(v);if(playing)await startSource(v);else offsetRef.current=v}
  const toggle=async()=>{if(!ready)return;if(playing){stopSource();offsetRef.current=position;setPlaying(false)}else{await startSource(!loop&&position>=duration?0:position)}}
  const copy=async()=>{await navigator.clipboard.writeText(location.href);setCopied(true);window.setTimeout(()=>setCopied(false),1600)}
  return <main className="shell player-shell"><Header right={<Link to={returnTo} className="back-link"><ArrowLeft size={15}/> {returnLabel}</Link>}/><div className="player-wrap">{loading?<div className="loading"><LoaderCircle className="spin" size={24}/> 正在載入音頻…</div>:error?<div className="setup error-card"><Disc3/><h2>無法播放</h2><p>{error}</p><Link to={returnTo} className="button secondary">{returnLabel}</Link></div>:track&&<><div className="player-kicker"><span className="live-dot"/> {(publicMode||isSharedTrack)?'SHARED PROJECT':'PRIVATE AUDIO'}</div><div className="record-art"><div className="record-ring ring-one"/><div className="record-ring ring-two"/><div className="record-center"><Waves size={30}/></div><div className="record-label">LR · WAV</div></div><div className="track-heading"><div className="eyebrow muted">NOW PLAYING</div><h1>{track.title}</h1><p>LOSSLESS WAV · {formatBytes(track.file_size_bytes)}</p></div><div className="player-panel"><div className="progress-times"><span>{formatTime(position)}</span><span>{formatTime(duration)}</span></div><input aria-label="播放進度" className="progress" type="range" min="0" max={duration||1} step="0.01" value={Math.min(position,duration||0)} onChange={e=>seek(Number(e.target.value))} style={{'--progress':`${duration?position/duration*100:0}%`} as CSSProperties}/><div className="transport"><button className={`icon-button loop-button ${loop?'active':''}`} title="切換循環播放" onClick={()=>setLoop(v=>!v)}><Repeat2 size={19}/></button><button className="icon-button" title="回到開頭" onClick={()=>seek(0)}><ArrowLeft size={19}/></button><button className="play-button" onClick={toggle} disabled={!ready}>{playing?<Pause fill="currentColor" size={23}/>:<Play fill="currentColor" size={23}/>}</button><button className="icon-button" title="重新播放" onClick={()=>{seek(0);if(!playing)startSource(0)}}><Repeat2 size={18}/></button><button className="icon-button" title="分享連結" onClick={copy}>{copied?<Check size={19}/>:<Share2 size={19}/>}</button></div><div className="player-bottom"><div className="volume-control">{volume===0?<VolumeX size={16}/>:<Volume2 size={16}/>}<input aria-label="音量" type="range" min="0" max="1" step=".01" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></div><span className={loop?'loop-status':'loop-status off'}><span/>{loop?'循環播放中':'單次播放'}</span></div></div><button className="share-wide" onClick={copy}>{copied?<Check size={16}/>:<Copy size={16}/>} {copied?'已複製分享連結':'複製分享連結'}</button><div className="player-footnote"><Headphones size={14}/> 使用 Web Audio 原生循環播放 · 原始 WAV 不轉碼</div></>}</div><footer><span>LOOPROOM © 2026</span><span>KEEP THE SOUND GOING</span></footer></main>
}

function SharedProject(){
  const {token}=useParams();const [project,setProject]=useState<Project|null>(null);const [tracks,setTracks]=useState<Track[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('')
  useEffect(()=>{let active=true;async function load(){if(!supabase||!token){setError('分享連結無效。');setLoading(false);return}const {data:p,error:pe}=await supabase.from('projects').select('*').eq('share_token',token).eq('is_shared',true).maybeSingle();if(pe||!p){setError('找不到這個 Project，或擁有者已關閉分享。');setLoading(false);return}const {data:t,error:te}=await supabase.from('tracks').select('*').eq('project_id',p.id).order('created_at',{ascending:true});if(te){setError(errText(te));setLoading(false);return}if(active){setProject(p as Project);setTracks((t||[]) as Track[]);setLoading(false)}}load();return()=>{active=false}},[token])
  return <main className="shell"><Header/><section className="shared-project">{loading?<div className="loading"><LoaderCircle className="spin"/> 正在載入 Project…</div>:error?<div className="setup"><h2>無法開啟分享</h2><p>{error}</p></div>:project&&<><div className="player-kicker"><span className="live-dot"/> SHARED PROJECT</div><h1>{project.name}</h1><p className="muted-copy">這是透過 Looproom 分享的音樂 Project。選擇音軌即可播放，無需登入。</p>{tracks.length?<div className="track-list shared-list">{tracks.map((t,i)=><div className="track-row" key={t.id}><div className="track-number">{String(i+1).padStart(2,'0')}</div><div className="track-icon"><Music2 size={17}/></div><div className="track-info"><strong>{t.title}</strong><span>{formatTime(t.duration_seconds)} · {formatBytes(t.file_size_bytes)}</span></div><Link className="button primary" to={`/track/${t.id}?from=${encodeURIComponent(`/project/${token}`)}`}><Play size={15}/> 播放</Link></div>)}</div>:<div className="empty-tracks"><FileAudio/><strong>這個 Project 目前沒有音軌</strong></div>}</>}</section><footer><span>LOOPROOM © 2026</span><span>SHARED WITH YOU</span></footer></main>
}

export default function App(){return <Routes><Route path="/" element={<Library/>}/><Route path="/track/:id" element={<Player/>}/><Route path="/project/:token" element={<SharedProject/>}/></Routes>}
