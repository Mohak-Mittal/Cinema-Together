import {useEffect,useRef,useState} from 'react'
import type {User,RealtimeChannel} from '@supabase/supabase-js'
import {db,Media,Room} from './supabase'
import {repo,isAudio} from './repo'
import Player,{EMOJI,Burst} from './Player'
type Msg={id:number;user_id:string;name:string;body:string;created_at:string}

export default function Watch({id,user}:{id:string;user:User}){
  const [room,setRoom]=useState<Room|null>(null),[media,setMedia]=useState<Media[]>([]),[msgs,setMsgs]=useState<Msg[]>([])
  const [src,setSrc]=useState(''),[online,setOnline]=useState<string[]>([]),[err,setErr]=useState(''),[blocked,setBlocked]=useState(false)
  const [local,setLocal]=useState<{url:string;key:string;name:string}|null>(null),[bursts,setBursts]=useState<Burst[]>([]),[text,setText]=useState(''),[live,setLive]=useState(false),[theater,setTheater]=useState(false)
  const v=useRef<HTMLVideoElement>(null),R=useRef<Room|null>(null),offset=useRef(0),end=useRef<HTMLDivElement>(null),C=useRef<RealtimeChannel>(),last=useRef(0)
  const name=String(user.user_metadata.name||user.email!.split('@')[0])
  const now=()=>Date.now()+offset.current
  const target=(r:Room)=>r.position+(r.playing?Math.max(0,now()-Date.parse(r.updated_at))/1000*r.rate:0)

  function apply(){
    const r=R.current,el=v.current;if(!r||!el||el.readyState<1)return
    const t=Math.min(target(r),el.duration||Infinity),d=t-el.currentTime
    if(Math.abs(d)>1.5||(!r.playing&&Math.abs(d)>.3))el.currentTime=t
    el.playbackRate=r.playing&&Math.abs(d)>.25&&Math.abs(d)<=1.5?r.rate*(d>0?1.05:.95):r.rate
    if(r.playing&&el.paused&&!el.ended)el.play().catch(()=>setBlocked(true))
    if(!r.playing&&!el.paused)el.pause()
  }
  const take=(r:Room)=>{R.current=r;setRoom(r);apply()}
  async function publish(p:Partial<Room>){
    const r=R.current,el=v.current;if(!r||!el)return
    const next={position:el.currentTime,playing:r.playing,rate:r.rate,...p}
    R.current={...r,...next,updated_at:new Date(now()).toISOString()};setRoom(R.current)
    const {error}=await db.from('rooms').update(next).eq('id',id)
    if(error){setErr(error.message);refresh()}
  }
  async function refresh(){
    const [r,m,c,t]=await Promise.all([db.from('rooms').select('*').eq('id',id).single(),db.from('media').select('*'),
      db.from('messages').select('*').eq('room_id',id).order('id',{ascending:false}).limit(200),db.rpc('server_time')])
    if(r.error)return setErr('This room is closed or you are not a member.')
    if(t.data)offset.current=Date.parse(t.data)-Date.now()
    setMedia(m.data??[]);setMsgs((c.data??[]).reverse());take(r.data)
  }
  useEffect(()=>{
    let ch:RealtimeChannel|undefined,dead=false
    db.realtime.setAuth().then(()=>{
      if(dead)return
      ch=db.channel('room:'+id,{config:{private:true,presence:{key:user.id}}})
      C.current=ch
      ch.on('broadcast',{event:'react'},({payload})=>float(payload.emoji,String(payload.name).slice(0,40)))
      ch.on('postgres_changes',{event:'UPDATE',schema:'public',table:'rooms',filter:'id=eq.'+id},p=>{
        const r=p.new as Room,changed=r.media_id!==R.current?.media_id
        if(Date.parse(r.updated_at)>=Date.parse(R.current?.updated_at??'0')-1000)take(r)
        if(changed)refresh()})
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'room_id=eq.'+id},p=>
        setMsgs(a=>a.some(x=>x.id===p.new.id)?a:[...a,p.new as Msg]))
      .on('presence',{event:'sync'},()=>setOnline(Object.values(ch!.presenceState<{name:string}>()).map(x=>x[0].name)))
      .subscribe(st=>{setLive(st==='SUBSCRIBED');if(st==='SUBSCRIBED'){ch!.track({name});refresh()}})
    })
    refresh()
    const timer=setInterval(apply,2000)
    return()=>{dead=true;clearInterval(timer);if(ch)db.removeChannel(ch)}
  },[id])
  const current=media.find(m=>m.id===room?.media_id)
  useEffect(()=>{setSrc('');if(current)db.storage.from('media').createSignedUrl(current.path,21600).then(r=>r.data?setSrc(r.data.signedUrl):setErr('Could not open this file.'))},[current?.path])
  useEffect(()=>{end.current?.scrollIntoView({block:'nearest'})},[msgs.length])

  const pick=(media_id:string|null,repo_file:string|null)=>{setErr('');setLocal(null);publish({media_id,repo_file,playing:false,position:0})}
  const file=room?.repo_file??''
  function float(emoji:string,who:string){
    if(EMOJI.includes(emoji))setBursts(a=>[...a.slice(-36),...Array.from({length:6},(_,i)=>({key:crypto.randomUUID(),emoji,name:i?'':who,x:62+Math.random()*30}))])
  }
  function react(emoji:string){
    if(Date.now()-last.current<400)return
    last.current=Date.now();float(emoji,name)
    C.current?.send({type:'broadcast',event:'react',payload:{emoji,name}})
  }
  function openFile(f?:File){
    if(!f)return
    if(local)URL.revokeObjectURL(local.url)
    setErr('');setLocal({url:URL.createObjectURL(f),key:f.name+':'+f.size,name:f.name})
    if(R.current?.media_id||R.current?.repo_file)publish({media_id:null,...(R.current.repo_file?{repo_file:null}:{}),playing:false,position:0})
  }
  useEffect(()=>{if(room?.media_id||room?.repo_file)setLocal(null)},[room?.media_id,room?.repo_file])
  async function send(){
    const body=text.trim();if(!body)return
    const {error}=await db.from('messages').insert({room_id:id,name,body});if(error)setErr(error.message);else setText('')
  }
  async function leave(){
    const host=room?.host===user.id
    if(!confirm(host?'Close this room for everyone?':'Leave this room?'))return
    const {error}=host?await db.from('rooms').delete().eq('id',id):await db.from('room_members').delete().eq('room_id',id).eq('user_id',user.id)
    if(error)setErr(error.message);else location.hash=''
  }
  if(!room)return <main className="narrow">{err||'Joining room…'} <a href="#">Back home</a></main>
  return <main className={theater?'theater':''}>
    <header className="row"><a href="#">Home</a><h1>{room.name}</h1>
      <span>{live?'Connected':'Reconnecting…'}. Here now: {online.join(', ')||'just you'}</span></header>
    {err&&<p role="alert">{err}</p>}
    <div className="watch"><section>
      <Player v={v} src={local?.url??repo[file]??src} mediaKey={local?.key??(file||current?.id||'')} title={local?.name??(file||current?.name||'')} audio={local?isAudio(local.name):file?isAudio(file):current?.kind==='audio'} rate={room.rate} bursts={bursts} react={react}
        done={k=>setBursts(a=>a.filter(b=>b.key!==k))} setRate={r=>{publish({rate:r});apply()}}
        stop={()=>{if(v.current){v.current.pause();v.current.currentTime=0;publish({playing:false,position:0})}}}
        events={{onLoadedMetadata:apply,
          onPlay:()=>{setBlocked(false);if(!R.current?.playing)publish({playing:true})},
          onPause:()=>{if(R.current?.playing&&!v.current!.ended)publish({playing:false})},
          onSeeked:()=>{if(Math.abs(v.current!.currentTime-target(R.current!))>1.5)publish({})},
          onEnded:()=>{if(R.current?.playing)publish({playing:false})},
          onError:()=>setErr('Your browser cannot play this file. Try MP4 (H.264/AAC), WebM or MP3.')}}>
        {blocked&&<button className="primary join" onClick={()=>{setBlocked(false);apply()}}>Tap to join playback</button>}
      </Player>
      <div className="row wrap">
        <label className="file">Open a file from this device<input type="file" accept="video/*,audio/*,.mkv" onChange={e=>{openFile(e.target.files?.[0]);e.target.value=''}}/></label>
        {local&&<span>Playing your copy of {local.name}. Your partner needs to open the same file.</span>}
        <button onClick={()=>setTheater(!theater)}>{theater?'Show chat':'Theater mode'}</button>
        <button onClick={()=>navigator.clipboard.writeText(`${location.origin}${location.pathname}#join=${room.code}`).then(()=>alert('Invite link copied'),()=>prompt('Invite code',room.code))}>Copy invite</button>
        <button onClick={leave}>{room.host===user.id?'Close room':'Leave room'}</button>
      </div>
      <h2>Pick something to watch or play</h2>
      <div className="rail">
        {Object.keys(repo).map(n=><button key={n} className={'poster'+(file===n?' on':'')} onClick={()=>pick(null,n)}>
          {isAudio(n)?<i>🎵</i>:<video src={repo[n]+'#t=2'} muted playsInline preload="metadata"/>}<span>{n.replace(/\.\w+$/,'')}</span></button>)}
        {media.map(m=><button key={m.id} className={'poster'+(room.media_id===m.id?' on':'')} onClick={()=>pick(m.id,null)}><i>{m.kind==='audio'?'🎵':'🎬'}</i><span>{m.name}</span></button>)}
      </div>
      {!media.length&&!Object.keys(repo).length&&<p>Nothing here yet. Upload on the home page, or add small files to the movies folder.</p>}
    </section>
    {!theater&&<aside className="card"><div className="log">{msgs.map(m=><p key={m.id} className={m.user_id===user.id?'me':''}><small>{m.name}, {new Date(m.created_at).toLocaleTimeString([],{timeStyle:'short'})}</small>{m.body}</p>)}<div ref={end}/></div>
      <form className="row" onSubmit={e=>{e.preventDefault();send()}}><input value={text} onChange={e=>setText(e.target.value)} maxLength={1000} placeholder="Message"/><button className="primary">Send</button></form></aside>}
    </div>
  </main>
}
