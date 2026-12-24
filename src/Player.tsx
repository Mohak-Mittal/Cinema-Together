import {useEffect,useRef,useState,ReactNode,RefObject,VideoHTMLAttributes} from 'react'
export const EMOJI=['😂','❤️','😭','🔥','😮','👏','💀','🤯','🥹']
export const RATES=[.25,.5,.75,1,1.25,1.5,1.75,2,2.5,3,4]
export type Burst={key:string;emoji:string;name:string;x:number}
const fmt=(s:number)=>{s=Math.floor(s||0);return [s/3600|0,(s/60|0)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')}
// Rebuild subtitles with the chosen delay and height; accepts SRT or WebVTT
function vtt(text:string,delay:number,line:number){
  const ms=(t:string)=>t.replace(',','.').split(':').reduce((a,n)=>a*60+Number(n),0)
  const out=(s:number)=>fmt(Math.max(0,s))+'.'+String(Math.round(Math.max(0,s)*1000)%1000).padStart(3,'0')
  const body=text.replace(/^\uFEFF?WEBVTT.*/,'').replace(/\r/g,'').replace(/((?:\d+:)?\d\d:\d\d[.,]\d{3}) --> ((?:\d+:)?\d\d:\d\d[.,]\d{3}).*/g,
    (_,a,b)=>`${out(ms(a)+delay)} --> ${out(ms(b)+delay)} line:${line}%`)
  return 'WEBVTT\n\n'+body
}
type Props={v:RefObject<HTMLVideoElement>;src:string;mediaKey:string;rate:number;setRate:(r:number)=>void;stop:()=>void;
  react:(e:string)=>void;bursts:Burst[];done:(k:string)=>void;events:VideoHTMLAttributes<HTMLVideoElement>;children?:ReactNode;title:string;audio:boolean}
export default function Player({v,src,mediaKey,rate,setRate,stop,react,bursts,done,events,children,title,audio}:Props){
  const box=useRef<HTMLDivElement>(null),timer=useRef(0)
  const [t,setT]=useState(0),[dur,setDur]=useState(0),[paused,setPaused]=useState(true),[vol,setVol]=useState(1),[muted,setMuted]=useState(false)
  const [idle,setIdle]=useState(false),[panel,setPanel]=useState<''|'settings'|'emoji'>(''),[hover,setHover]=useState<{x:number;t:number}|null>(null)
  const [fit,setFit]=useState('contain'),[names,setNames]=useState(true),[resume,setResume]=useState(0)
  const [raw,setRaw]=useState(''),[delay,setDelay]=useState(0),[line,setLine]=useState(88),[size,setSize]=useState(100),[color,setColor]=useState('#ffffff'),[bg,setBg]=useState(true),[show,setShow]=useState(true),[track,setTrack]=useState('')
  useEffect(()=>{if(!raw)return setTrack('');const u=URL.createObjectURL(new Blob([vtt(raw,delay,line)],{type:'text/vtt'}));setTrack(u);return()=>URL.revokeObjectURL(u)},[raw,delay,line])
  useEffect(()=>{const tr=v.current?.textTracks;if(tr)for(const x of Array.from(tr))x.mode=show?'showing':'hidden'},[track,show])
  useEffect(()=>{setRaw('');setDelay(0);setT(0);setDur(0);setResume(0)},[mediaKey])
  const seek=(n:number)=>{if(v.current)v.current.currentTime+=n}
  const toggle=()=>{const el=v.current;if(el)el.paused?el.play():el.pause()}
  const volume=(n:number)=>{const el=v.current;if(el){el.volume=Math.min(1,Math.max(0,n));el.muted=false}}
  const full=()=>{if(document.fullscreenElement)document.exitFullscreen();else if(box.current?.requestFullscreen)box.current.requestFullscreen();else (v.current as any)?.webkitEnterFullscreen?.()}
  const pip=()=>{document.pictureInPictureElement?document.exitPictureInPicture():v.current?.requestPictureInPicture?.().catch(()=>{})}
  const wake=()=>{setIdle(false);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setIdle(true),3000)}
  const keys=useRef<(e:KeyboardEvent)=>void>(()=>{})
  keys.current=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||(e.target as HTMLElement).closest('input,select,textarea,button'))return
    const step=(d:number)=>setRate(RATES[Math.min(RATES.length-1,Math.max(0,RATES.indexOf(rate)+d))])
    const map:Record<string,()=>void>={' ':toggle,k:toggle,ArrowLeft:()=>seek(-10),ArrowRight:()=>seek(10),j:()=>seek(-30),l:()=>seek(30),
      ArrowUp:()=>volume((v.current?.volume??1)+.1),ArrowDown:()=>volume((v.current?.volume??1)-.1),m:()=>{if(v.current)v.current.muted=!v.current.muted},f:full,p:pip,'<':()=>step(-1),'>':()=>step(1)}
    EMOJI.forEach((x,i)=>map[String(i+1)]=()=>react(x))
    const fn=map[e.key.length===1?e.key.toLowerCase():e.key];if(fn){e.preventDefault();wake();fn()}
  }
  useEffect(()=>{const h=(e:KeyboardEvent)=>keys.current(e);addEventListener('keydown',h);return()=>removeEventListener('keydown',h)},[])
  const at=(e:React.PointerEvent<HTMLElement>)=>{const r=e.currentTarget.getBoundingClientRect(),p=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));setHover({x:p*100,t:p*dur})}
  return <div ref={box} className={'screen'+(idle&&!paused&&!panel?' idle':'')} onPointerMove={wake} onPointerDown={wake}>
    <style>{`.screen video::cue{font-size:${size}%;color:${color};background:${bg?'#000c':'transparent'}}`}</style>
    {src?<video ref={v} src={src} playsInline style={{objectFit:fit==='cover'?'cover':fit==='fill'?'fill':'contain'}} {...events} onClick={toggle}
      onLoadedMetadata={e=>{setDur(e.currentTarget.duration);setResume(Number(localStorage.getItem('pos:'+mediaKey))||0);events.onLoadedMetadata?.(e)}}
      onTimeUpdate={e=>{const c=e.currentTarget.currentTime;setT(c);if(c>30)localStorage.setItem('pos:'+mediaKey,String(c))}}
      onPlay={e=>{setPaused(false);wake();events.onPlay?.(e)}} onPause={e=>{setPaused(true);events.onPause?.(e)}}
      onVolumeChange={e=>{setVol(e.currentTarget.volume);setMuted(e.currentTarget.muted)}}>
      {track&&<track key={track} kind="subtitles" src={track} label="Subtitles" default/>}</video>:<p>Choose something from your library, or open a file from this device.</p>}
    {audio&&src&&<div className="disc"><b className={paused?'':'spin'}>🎵</b><span>{title}</span></div>}
    <div className="floats" aria-hidden="true">{bursts.map(b=><span key={b.key} style={{left:b.x+'%'}} onAnimationEnd={()=>done(b.key)}>{b.emoji}{names&&<small>{b.name}</small>}</span>)}</div>
    {children}
    {src&&resume>30&&resume<dur-60&&Math.abs(resume-t)>30&&t<10&&<button className="resume" onClick={()=>{v.current!.currentTime=resume;setResume(0)}}>Resume from {fmt(resume)}</button>}
    {src&&<div className="bar">
      <div className="seek" onPointerMove={at} onPointerLeave={()=>setHover(null)}>{hover&&<output style={{left:hover.x+'%'}}>{fmt(hover.t)}</output>}
        <input type="range" aria-label="Seek" max={dur||0} step="any" value={t} onChange={e=>{v.current!.currentTime=+e.target.value}}/></div>
      <div className="row wrap">
        <button onClick={toggle}>{paused?'Play':'Pause'}</button><button onClick={stop}>Stop</button>
        {[-30,-10,-5,5,10,30].map(n=><button key={n} className="skip" onClick={()=>seek(n)}>{n>0?'+':''}{n}s</button>)}
        <span>{fmt(t)} / {fmt(dur)}</span>
        <button onClick={()=>{v.current!.muted=!muted}}>{muted?'Unmute':'Mute'}</button>
        <input type="range" aria-label="Volume" max={1} step={.05} value={muted?0:vol} onChange={e=>volume(+e.target.value)}/>
        <button onClick={()=>setPanel(panel==='settings'?'':'settings')}>Settings</button><button onClick={full}>Fullscreen</button>
      </div></div>}
    <div className="hearts">{EMOJI.slice(0,6).map(e=><button key={e} aria-label={'React '+e} onClick={()=>react(e)}>{e}</button>)}</div>
    <button className="reactbtn" aria-label="Reactions" onClick={()=>setPanel(panel==='emoji'?'':'emoji')}>😊</button>
    {panel==='emoji'&&<div className="picker">{EMOJI.map(e=><button key={e} onClick={()=>react(e)}>{e}</button>)}</div>}
    {panel==='settings'&&<div className="settings">
      <details open><summary>Playback</summary><label>Speed<select value={rate} onChange={e=>setRate(+e.target.value)}>{RATES.map(r=><option key={r} value={r}>{r}x</option>)}</select></label></details>
      <details><summary>Subtitles</summary>
        <label>File (.srt, .vtt)<input type="file" accept=".srt,.vtt" onChange={async e=>{const f=e.target.files?.[0];if(f){setRaw(await f.text());setShow(true)}}}/></label>
        <label><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/> Show subtitles</label>
        <label>Size<input type="range" min={60} max={220} value={size} onChange={e=>setSize(+e.target.value)}/></label>
        <label>Color<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label>
        <label>Height<input type="range" min={5} max={92} value={line} onChange={e=>setLine(+e.target.value)}/></label>
        <label><input type="checkbox" checked={bg} onChange={e=>setBg(e.target.checked)}/> Background</label>
        <label>Delay (seconds)<input type="number" step={.25} value={delay} onChange={e=>setDelay(+e.target.value)}/></label></details>
      <details><summary>Audio</summary><p>Volume is on the control bar. Switching audio tracks isn’t available in most browsers.</p></details>
      <details><summary>Video</summary><label>Aspect<select value={fit} onChange={e=>setFit(e.target.value)}><option value="contain">Original</option><option value="cover">Crop to fill</option><option value="fill">Stretch</option></select></label><button onClick={pip}>Picture-in-picture</button></details>
      <details><summary>Appearance</summary><label><input type="checkbox" checked={names} onChange={e=>setNames(e.target.checked)}/> Names on reactions</label></details>
    </div>}
  </div>
}
