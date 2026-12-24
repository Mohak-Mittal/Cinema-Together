import {useEffect,useState,FormEvent} from 'react'
import type {Session} from '@supabase/supabase-js'
import * as tus from 'tus-js-client'
import {db,configured,URL_,KEY,Media,Room} from './supabase'
import Watch from './Room'

export default function App(){
  const [s,setS]=useState<Session|null>(null),[ready,setReady]=useState(false),[recovery,setRecovery]=useState(false)
  const [hash,setHash]=useState(location.hash)
  useEffect(()=>{
    const h=()=>setHash(location.hash);addEventListener('hashchange',h)
    db.auth.getSession().then(r=>{setS(r.data.session);setReady(true)})
    const {data}=db.auth.onAuthStateChange((e,x)=>{setS(x);if(e==='PASSWORD_RECOVERY')setRecovery(true)})
    return()=>{removeEventListener('hashchange',h);data.subscription.unsubscribe()}
  },[])
  if(!configured)return <main className="card narrow"><h1>Connect Supabase</h1><p>Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild. See README.md.</p></main>
  if(!ready)return <main className="narrow">Loading…</main>
  if(!s||recovery)return <Auth recovery={recovery} done={()=>setRecovery(false)}/>
  const room=hash.match(/^#room=([\w-]+)/)?.[1]
  return room?<Watch key={room} id={room} user={s.user}/>:<Home s={s} join={hash.match(/^#join=(\w+)/)?.[1]}/>
}

function Auth({recovery,done}:{recovery:boolean;done:()=>void}){
  const [mode,setMode]=useState<'in'|'up'|'reset'>('in'),[msg,setMsg]=useState('')
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
    const redirect=location.origin+location.pathname
    const {error}=recovery?await db.auth.updateUser({password:f.password})
      :mode==='in'?await db.auth.signInWithPassword({email:f.email,password:f.password})
      :mode==='up'?await db.auth.signUp({email:f.email,password:f.password,options:{data:{name:f.name},emailRedirectTo:redirect}})
      :await db.auth.resetPasswordForEmail(f.email,{redirectTo:redirect})
    if(error)setMsg(error.message);else if(recovery)done();else if(mode!=='in')setMsg('Check your email to continue.')
  }
  return <main className="card narrow"><h1>Cinema Together</h1><p>Your own screening room, for two places at once.</p>
    <form onSubmit={submit}>
      {!recovery&&mode==='up'&&<input name="name" placeholder="Display name" required maxLength={40}/>}
      {!recovery&&<input name="email" type="email" placeholder="Email" required/>}
      {(recovery||mode!=='reset')&&<input name="password" type="password" placeholder={recovery?'New password':'Password'} minLength={8} required/>}
      <button className="primary">{recovery?'Save password':mode==='in'?'Log in':mode==='up'?'Sign up':'Send reset link'}</button>
    </form>
    <p role="status">{msg}</p>
    {!recovery&&<div className="row"><button onClick={()=>setMode(mode==='in'?'up':'in')}>{mode==='in'?'Create account':'Back to log in'}</button><button onClick={()=>setMode('reset')}>Forgot password</button></div>}
  </main>
}

function Home({s,join}:{s:Session;join?:string}){
  const [rooms,setRooms]=useState<Room[]>([]),[media,setMedia]=useState<Media[]>([])
  const [msg,setMsg]=useState(''),[pct,setPct]=useState<number|null>(null),[q,setQ]=useState(''),[sort,setSort]=useState('new'),[fav,setFav]=useState<string[]>(()=>JSON.parse(localStorage.getItem('fav')||'[]'))
  const name=String(s.user.user_metadata.name||s.user.email!.split('@')[0])
  async function load(){
    const [r,m]=await Promise.all([db.from('rooms').select('*').order('updated_at',{ascending:false}),
      db.from('media').select('*').eq('owner',s.user.id).order('created_at',{ascending:false})])
    if(r.error||m.error)setMsg((r.error||m.error)!.message)
    setRooms(r.data??[]);setMedia(m.data??[])
  }
  useEffect(()=>{load()},[])
  async function enter(fn:'create_room'|'join_room',value:string){
    const {data,error}=await db.rpc(fn,{value,display:name})
    if(error)setMsg(error.message);else location.hash='room='+data
  }
  const form=(fn:'create_room'|'join_room',label:string,hint:string,initial='')=>
    <form className="row" onSubmit={e=>{e.preventDefault();enter(fn,String(new FormData(e.currentTarget).get('v')))}}>
      <input name="v" placeholder={hint} defaultValue={initial} required maxLength={60}/><button className="primary">{label}</button></form>
  function upload(file:File){
    if(!/^(video|audio)\//.test(file.type))return setMsg('Choose a video or audio file.')
    const path=`${s.user.id}/${crypto.randomUUID()}.${file.name.split('.').pop()!.replace(/\W/g,'')}`
    setPct(0);setMsg('')
    const up=new tus.Upload(file,{
      endpoint:`${URL_}/storage/v1/upload/resumable`,chunkSize:6*1024*1024,retryDelays:[0,3000,6000,12000],
      uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,
      metadata:{bucketName:'media',objectName:path,contentType:file.type},
      onBeforeRequest:async req=>{const t=(await db.auth.getSession()).data.session?.access_token;req.setHeader('authorization',`Bearer ${t}`);req.setHeader('apikey',KEY!)},
      onProgress:(a,b)=>setPct(Math.round(a/b*100)),
      onError:e=>{setPct(null);setMsg('Upload failed. Choose the file again to retry. '+e.message)},
      onSuccess:async()=>{const {error}=await db.from('media').insert({name:file.name,path,size:file.size,kind:file.type.split('/')[0]});setPct(null);if(error)setMsg(error.message);load()}
    })
    up.start()
  }
  async function remove(m:Media){
    if(!confirm(`Permanently delete the uploaded copy of “${m.name}”? Files on your computer are not touched.`))return
    const {error}=await db.storage.from('media').remove([m.path])
    const r=error?{error}:await db.from('media').delete().eq('id',m.id)
    if(r.error)setMsg(r.error.message);load()
  }
  async function rename(m:Media){
    const n=prompt('New name',m.name)?.trim();if(!n)return
    const {error}=await db.from('media').update({name:n}).eq('id',m.id);if(error)setMsg(error.message);load()
  }
  const star=(k:string)=>{const n=fav.includes(k)?fav.filter(x=>x!==k):[...fav,k];setFav(n);localStorage.setItem('fav',JSON.stringify(n))}
  const list=media.filter(m=>m.name.toLowerCase().includes(q.toLowerCase())&&(sort!=='fav'||fav.includes(m.id))).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='size'?b.size-a.size:0)
  return <main>
    <header className="row"><h1>Welcome, {name}</h1><button onClick={()=>db.auth.signOut()}>Log out</button></header>
    {msg&&<p role="alert">{msg}</p>}
    <div className="hero"><h2>Movie night, even when you’re apart</h2><p>Open a room, send the invite, press play.</p></div>
    <section className="grid">
      <div className="card"><h2>Start a room</h2>{form('create_room','Create room','Room name')}
        <h2>Join a room</h2>{form('join_room','Join room','Invite code',join)}</div>
      <div className="card"><h2>Your rooms</h2>{rooms.length?rooms.map(r=><a className="item" key={r.id} href={'#room='+r.id}>{r.name}</a>):<p>No rooms yet. Create one and send the invite.</p>}</div>
    </section>
    <section className="card library"><h2>My list</h2>
      <label className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(pct===null&&e.dataTransfer.files[0])upload(e.dataTransfer.files[0])}}>
        Drop a movie or song here, or choose a file<input type="file" accept="video/*,audio/*" disabled={pct!==null} onChange={e=>{if(e.target.files?.[0])upload(e.target.files[0]);e.target.value=''}}/></label>
      {pct!==null&&<><progress value={pct} max={100}/> {pct}%</>}
      <input placeholder="Search your library" value={q} onChange={e=>setQ(e.target.value)}/>
      <select aria-label="Sort" value={sort} onChange={e=>setSort(e.target.value)}><option value="new">Recently added</option><option value="name">Name</option><option value="size">Largest</option><option value="fav">Favorites only</option></select>
      {list.map(m=><div className="item row" key={m.id}>
        <span>{m.kind==='audio'?'🎵':'🎬'} {m.name} <small>{(m.size/1048576).toFixed(1)} MB, added {new Date((m as Media&{created_at:string}).created_at).toLocaleDateString()}</small></span>
        <span><button aria-pressed={fav.includes(m.id)} onClick={()=>star(m.id)}>{fav.includes(m.id)?'★':'☆'}</button><button onClick={()=>rename(m)}>Rename</button><button onClick={()=>remove(m)}>Delete</button></span></div>)}
      {!media.length&&<p>Your library is empty. Upload something to watch together.</p>}
    </section>
  </main>
}
