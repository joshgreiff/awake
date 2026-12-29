import {useEffect,useRef,useState} from 'react';
import {questions,reflection,remember,type Rhythm} from './reflectionStore';
import {read,stars} from './MasterVision';
import {loadJournal} from './journal';
import './practice.css';

type Mode='start'|'compose'|'review'|'kept'|'quiet'|'choose'|'picture';
export default function Practice({close,morning,light,place}:{place:'pond'|'grove'|'bench';close:()=>void;morning:boolean;light:(v:boolean)=>void}){
  const scenes=['Imagine waking up a year from today. Where does the light fall?','Who is there? What do you hear before you reach for your phone?','Picture one choice that comes more easily now. Watch yourself make it.','What part of that morning could you live today?'];
  const [frame,advance]=useState(0);
  const shell=useRef<HTMLDialogElement>(null);
  const [mode,setMode]=useState<Mode>(place==='grove'?'quiet':place==='bench'?'compose':'start');
  const [period,setPeriod]=useState<Rhythm>(place==='bench'?'Workshop':'Morning');
  const [index,step]=useState(0);
  const [answers,write]=useState<string[]>([]);
  const [line,setLine]=useState('');
  const [error,setError]=useState('');
  const [exported,setExported]=useState(false);
  const [pages]=useState(read);
  const latest=pages.filter((p,i)=>pages.findIndex(q=>q.id===p.id)===i);
  const qs=questions[period];
  const text=reflection(period,answers,line);
  const dirty=!!text||!!line.trim();
  useEffect(()=>{const el=shell.current!;el.showModal();return()=>el.close()},[]);
  function finish(){
    if(mode==='kept'||!dirty||confirm('Leave without saving these words?'))close();
  }
  function start(p:Rhythm){
    if(p!==period&&text&&!confirm('Start a different reflection and discard your answers?'))return;
    if(p!==period)write([]);
    setPeriod(p);step(0);setMode('compose');
  }
  function backup(){
    const data={exported:new Date().toISOString(),vision:pages,journal:loadJournal()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='Awake-'+Date.now()+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);setExported(true);
  }
  return <dialog className={'practice '+(mode==='quiet'||mode==='picture'?'quiet':'')} ref={shell} aria-label="Reflection" onCancel={e=>{e.preventDefault();finish()}}>
    {mode==='picture'?<div className="rp-still">
      <blockquote key={frame}>{scenes[frame]}</blockquote>
      {line.trim()&&<p className="rp-line">{line}</p>}
      {frame>0&&<button onClick={()=>advance(frame-1)}>Back</button>}
      <button onClick={()=>{if(frame===scenes.length-1)start('Morning');else advance(frame+1)}}>{frame===scenes.length-1?'Write one moment':'Continue'}</button>
      <button onClick={finish}>Finish</button>
    </div>:mode==='quiet'?<div className="rp-still">
      {line.trim()&&<blockquote>{line}</blockquote>}
      <button onClick={()=>setMode('start')}>{place==='grove'?'Reflect':'Return'}</button> <button onClick={finish}>Finish</button>
    </div>:<>
    <header><small>{mode==='start'?'The Clearing':mode==='choose'?'Master Vision':period+' reflection'}</small>
      <button onClick={finish}>{mode==='kept'?'Finish':'Close ×'}</button></header>
    {mode==='start'&&<>
      <h2>What would you like to carry with you?</h2>
      <textarea rows={2} maxLength={3000} aria-label="North Star" value={line} onChange={e=>setLine(e.target.value)} placeholder="I’m becoming someone who…"/>
      <div className="rp-actions">{latest.length>0&&<button onClick={()=>setMode('choose')}>Choose from my stars</button>}
        <button className="rp-gold" onClick={()=>{light(true);advance(0);setMode('picture')}}>Imagine a morning</button>
        <button onClick={()=>{if(!morning)light(true);setMode('quiet')}}>Watch the sunrise</button>
        <button onClick={()=>setMode('quiet')}>Sit quietly</button></div>
      {place==='bench'&&<button onClick={()=>start('Workshop')}>Return to the workbench</button>}
      <p className="rp-caption">Or take a moment to write</p>
      <div className="rp-actions">
        <button className="rp-gold" onClick={()=>start('Morning')}>Design today</button>
        <button onClick={()=>start('Evening')}>Look back</button>
        <button onClick={()=>start('Week')}>Shape the week</button>
      </div>
      <footer>Nothing is kept until you choose to save. <button onClick={backup}>Export journal &amp; visions</button>{exported&&<p>Export requested. The file includes your draft and is unencrypted.</p>}</footer>
    </>}
    {mode==='choose'&&<>
      <h2>Choose a scene</h2>
      {latest.map(p=><button className="rp-choice" key={p.when} onClick={()=>{setLine(p.scene);setMode('start')}}>
        <small>{stars[p.id][0]} · {new Date(p.when).toLocaleDateString()}</small><p>{p.scene}</p></button>)}
      <button onClick={()=>setMode('start')}>Back</button>
    </>}
    {mode==='compose'&&<>
      {line.trim()&&<blockquote>{line}</blockquote>}
      <h2>{qs[index]}</h2>
      <textarea key={index} autoFocus rows={4} maxLength={1600} aria-label={qs[index]} value={answers[index]||''} placeholder="A few words are enough." onChange={e=>{const copy=answers.slice();copy[index]=e.target.value;write(copy)}}/>
      <div className="rp-actions">
        <button onClick={()=>index?step(index-1):place==='bench'?finish():setMode('start')}>{index===0&&place==='bench'?'Close':'Back'}</button>
        {index<qs.length-1&&<button className="rp-gold" onClick={()=>step(index+1)}>{answers[index]?.trim()?'Next':'Skip'}</button>}
        {text&&<button onClick={()=>setMode('review')}>Review entry</button>}
        {index===qs.length-1&&!text&&<button onClick={finish}>Finish without saving</button>}
      </div>
    </>}
    {mode==='review'&&<>
      <p className="rp-copy">{text}</p>
      <p className="rp-caption">Save this exact entry to the journal in this browser?</p>
      <div className="rp-actions"><button onClick={()=>setMode('compose')}>Edit</button>
        <button className="rp-gold" onClick={()=>{if(remember(text,period))setMode('kept');else setError('Could not save here. Copy the entry before leaving.')}}>Save to journal</button>
        <button onClick={finish}>Leave without saving</button></div>
      {error&&<p role="alert">{error}</p>}
    </>}
    {mode==='kept'&&<>
      <h2>Saved in your journal.</h2>
      <p>Kept only in this browser on this device.</p>
      <button className="rp-gold" onClick={close}>Back to the Clearing</button>
    </>}
    </>}
  </dialog>
}
