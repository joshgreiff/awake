import { useState, useRef, useEffect } from 'react';
import './vision.css';

export const stars = [
  ['Freedom', 18, 62, 'Imagine an ordinary Tuesday when your time is yours. How does the morning unfold?', 'What could you leave off your calendar?'],
  ['Relationships', 25, 27, 'Who is sitting across from you? What do they know they can count on you for?', 'Who could you give your full attention to?'],
  ['Faith', 52, 12, 'Picture a quiet moment when you feel close to God. Where are you?', 'Where could you make room for stillness?'],
  ['Creation', 79, 32, 'Picture someone using something you made. What became possible for them?', 'What small piece could you finish?'],
  ['Adventure', 83, 70, 'Where do you wake up? What do you hear when you open the window?', 'What could you explore close to home?'],
  ['Health', 49, 79, 'What can your body do that makes you feel alive? Picture yourself doing it.', 'How could you move in a way you enjoy?'],
] as const;
const key='clearing_vision_v1';
type Page={id:number;scene:string;action:string;when:number};
export function read():Page[]{
  try{
    const entries=JSON.parse(localStorage.getItem(key)||'[]');
    return Array.isArray(entries)?entries.filter(v=>v&&Number.isInteger(v.id)&&stars[v.id]&&typeof v.scene==='string'&&typeof v.action==='string'&&Number.isFinite(v.when)):[];
  }catch{return []}
}
const date=(when:number)=>new Date(when).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
export default function MasterVision({exit}:{exit:()=>void}){
  const [pages,setPages]=useState(read);
  const [id,select]=useState(pages[0]?.id??0);
  const [mode,setMode]=useState<'read'|'edit'|'history'>('read');
  const [scene,setScene]=useState(''),[action,setAction]=useState('');
  const [error,setError]=useState('');
  const shell=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=shell.current!; d.showModal();return ()=>d.close()},[]);
  const past=pages.filter(p=>p.id===id);
  const current=past[0];
  const star=stars[id];
  function leaveEdit(){
    return mode!=='edit'||(scene===(current?.scene||'')&&action===(current?.action||''))||confirm('Discard your unsaved changes?');
  }
  function store(next:Page[]){
    try{localStorage.setItem(key,JSON.stringify(next));setPages(next);setError('');return true}
    catch{setError('Could not save in this browser. Copy your words before leaving.');return false}
  }
  function edit(){
    setScene(current?.scene||'');setAction(current?.action||'');setMode('edit');
  }
  function close(){if(leaveEdit())exit()}
  return <dialog ref={shell} className="vision" aria-label="Master Vision" onCancel={e=>{e.preventDefault();close()}}>
    <header><div><small>Navigation table</small><h1>Master Vision</h1></div><button onClick={close}>Back to ship ×</button></header>
    <div className="vision-body">
      <section aria-label="Choose a star">
        <div className="chart">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            {[19,34,45].map(r=><circle key={r} cx="50" cy="48" r={r} fill="none" stroke="#bcedef22" strokeWidth=".16"/>)}
            <polyline points="18,62 25,27 52,12 79,32 83,70 49,79 18,62 52,12 49,79 79,32" stroke="#a3efdd55" strokeWidth=".2" fill="none"/>
            <line x1="50" y1="48" x2={star[1]} y2={star[2]} stroke="#ffcd88" strokeWidth=".25" strokeDasharray="1 1"/>
            {Array.from({length:175},(_,i)=><circle key={i} cx={50+49*Math.sin(i*13.1)*Math.sqrt(i/175)} cy={48+46*Math.cos(i*13.1)*Math.sqrt(i/175)} r={i%6===0?0.23:0.093} fill="#e4f3ff" opacity=".6"/>)}
            <circle cx="50" cy="45" r="0.88" fill="#ffe5bb"/><path d="M46 51L50 47L54 51L50 48Z" fill="#ffe5bb"/>
          </svg>
          {stars.map(([title,x,y],i)=><button key={title} className="v-star" aria-pressed={id===i} style={{left:x+'%',top:y+'%'}} onClick={()=>{if(id!==i&&leaveEdit()){select(i);setMode('read');setError('')}}}>
            <i className={pages.some(p=>p.id===i)?'charted':''}/>{title}
          </button>)}
        </div>
      </section>
      <article>
        <small>{mode==='history'?'Earlier reflections':current?date(current.when):'A future worth imagining'}</small>
        <h2>{star[0]}</h2>
        {mode==='read'&&<>
          <p className="v-scene">{current?.scene||star[3]}</p>
          {current?.action&&<><small>{new Date(current.when).toDateString()===new Date().toDateString()?'Today':'Last intention'}</small><p>{current.action}</p></>}
          <div className="v-actions"><button className="v-primary" onClick={edit}>{current?'Revisit this vision':'Write this scene'}</button>
          {past.length>0&&<button onClick={()=>setMode('history')}>History</button>}</div>
        </>}
        {mode==='edit'&&<form onSubmit={e=>{e.preventDefault();if(scene.trim()&&store([{id,scene:scene.trim(),action:action.trim(),when:Date.now()},...pages]))setMode('read')}}>
          <label>{star[3]}<textarea autoFocus rows={4} maxLength={3000} value={scene} onChange={e=>setScene(e.target.value)} placeholder="I can see myself…" /></label>
          <label>{star[4]}<textarea rows={2} maxLength={500} value={action} onChange={e=>setAction(e.target.value)} placeholder="Today I’ll…" /></label>
          <div className="v-actions"><button disabled={!scene.trim()} className="v-primary">Save this version</button><button type="button" onClick={()=>{if(leaveEdit())setMode('read')}}>Cancel</button></div>
        </form>}
        {mode==='history'&&<><button onClick={()=>setMode('read')}>Back to star</button>
          {past.map(p=><section key={p.when}><small>{date(p.when)}</small><p>{p.scene}</p><p>{p.action}</p><button onClick={()=>{if(confirm('Delete this version from this browser?')&&store(pages.filter(q=>q!==p))&&past.length===1)setMode('read')}}>Delete version</button></section>)}</>}
        {error&&<p role="alert">{error}</p>}
        <div className="v-note">Saved only in this browser on this device.</div>
      </article>
    </div>
  </dialog>
}
