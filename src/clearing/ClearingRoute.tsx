import Practice from './Practice';
import MasterVision from './MasterVision';
import { useCallback, useEffect, useRef, useState } from 'react';
import './clearing.css';
import { ClearingStill } from './ClearingStill';
import { JournalPanel } from './JournalPanel';
import { ClearingAudio } from './engine/audio';
import { ClearingEngine, detectWebGL, type QualityMode, type WebGLSupport } from './engine/ClearingEngine';
import { isEditableTarget, type SeatState } from './engine/controls';
import type { Whisper } from './engine/story';
import { consumeResetParam, hasBeat, loadWorld, resetWorld } from './worldState';

const RELEASE_DELAY = 1200;
const WHISPER_FADE = 1100;

type View = 'intro' | 'exploring' | 'still';
type StillReason = 'unsupported' | 'chosen' | 'error' | 'lost';

const QUALITY_LABELS: Record<QualityMode, string> = {
  auto: 'Auto',
  low: 'Light',
  high: 'Rich',
};

function mediaMatches(query: string): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.(query).matches === true;
}

export default function ClearingRoute() {
  const [support] = useState<WebGLSupport>(() => detectWebGL());
  const [touch] = useState(() => mediaMatches('(hover: none) and (pointer: coarse)'));
  const [reducedMotion] = useState(() => mediaMatches('(prefers-reduced-motion: reduce)'));
  const [view, setView] = useState<View>(() => (support === 'none' ? 'still' : 'intro'));
  const [stillReason, setStillReason] = useState<StillReason>(
    support === 'none' ? 'unsupported' : 'chosen',
  );
  const [forced3D, setForced3D] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [quality, setQuality] = useState<QualityMode>('auto');
  const [vision,setVision] = useState(false);
  const [inCabin, setInCabin] = useState(false);
  const [practice,setPractice]=useState(false);
  const [morning,setMorning]=useState(false);
  const [guide,setGuide] = useState<'bench'|'grove'|'water'|'ship'|'fire'|'exit'|'table'|null>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const range = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [hasMoved, setHasMoved] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [instructionsGone, setInstructionsGone] = useState(false);
  const [nearSeat, setNearSeat] = useState(false);
  const [seatState, setSeatState] = useState<SeatState>('walking');
  const [journalOpen, setJournalOpen] = useState(false);
  const [interaction, setInteraction] = useState<string | null>(null);
  const [whisper, setWhisper] = useState<Whisper | null>(null);
  const [whisperShown, setWhisperShown] = useState(false);
  const [returning] = useState(() => {
    consumeResetParam();
    const world = loadWorld();
    return world.visits > 0 && hasBeat(world, 'arrival');
  });
  const whisperQueue = useRef<Whisper[]>([]);
  const [whisperTick, setWhisperTick] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ClearingEngine | null>(null);
  const audioRef = useRef<ClearingAudio | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const journalOpenRef = useRef(journalOpen);
  journalOpenRef.current = journalOpen;
  const showHelpRef = useRef(showHelp);
  showHelpRef.current = showHelp;
  const releasePending = useRef(false);
  const releaseTimer = useRef<number | null>(null);

  const wants3D = view !== 'still' && (support === 'ok' || forced3D);

  useEffect(() => {
    const previous = document.title;
    document.title = 'The Clearing · Awake';
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (!wants3D || !containerRef.current) return;
    let engine: ClearingEngine;
    try {
      engine = new ClearingEngine(containerRef.current, {
        quality,
        touch,
        reducedMotion,
        onLockChange: () => {},
        onFirstMove: () => setHasMoved(true),
        onContextLost: () => {
          setStillReason('lost');
          setView('still');
        },
        onNearSeat: setNearSeat,
        onSeatChange: setSeatState,
        onNearInteraction: setInteraction,
        onWhisper: (list) => {
          whisperQueue.current.push(...list);
          setWhisperTick((n) => n + 1);
        },
      });
    } catch (err) {
      console.error('[clearing] failed to start 3D scene', err);
      setStillReason('error');
      setView('still');
      return;
    }
    engineRef.current = engine;
    if (audioRef.current?.isEnabled) engine.setAudio(audioRef.current);
    if (viewRef.current === 'exploring') engine.setExploring(true);
    return () => {
      engine.dispose();
      engineRef.current = null;
      setNearSeat(false);
      setSeatState('walking');
      setMorning(false);
      setPractice(false);
      setGuide(null);
      setShowHelp(false);
      setInCabin(false);
      setVision(false);
      setJournalOpen(false);
      setInteraction(null);
    };
    // Quality is applied live below; recreating the scene for it would be wasteful.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants3D, touch, reducedMotion]);

  useEffect(() => {
    engineRef.current?.setQuality(quality);
  }, [quality]);

  // Show queued whispers one at a time: wait, fade in, hold, fade out.
  useEffect(() => {
    if (whisper || whisperQueue.current.length === 0) return;
    const delay = whisperQueue.current[0].delay ?? 0;
    const t = window.setTimeout(() => {
      const next = whisperQueue.current.shift();
      if (!next) return;
      setWhisper(next);
      setWhisperShown(true);
    }, delay * 1000);
    return () => window.clearTimeout(t);
  }, [whisper, whisperTick]);

  useEffect(() => {
    if (!whisper || !whisperShown) return;
    const hold = 3800 + whisper.text.length * 45;
    const t = window.setTimeout(() => setWhisperShown(false), hold);
    return () => window.clearTimeout(t);
  }, [whisper, whisperShown]);

  useEffect(() => {
    if (!whisper || whisperShown) return;
    const t = window.setTimeout(() => setWhisper(null), WHISPER_FADE);
    return () => window.clearTimeout(t);
  }, [whisper, whisperShown]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as {
      __clearing?: {
        resetWorld(): void;
        teleport(x: number, z: number, yaw: number, pitch?: number): void;
        trigger(name: 'signal' | 'sky'): void;
      };
    };
    w.__clearing = {
      trigger: (name) => engineRef.current?.debugTrigger(name),
      teleport: (x, z, yaw, pitch) => engineRef.current?.debugTeleport(x, z, yaw, pitch),
      resetWorld: () => {
        resetWorld();
        engineRef.current?.reloadWorld();
        console.info('[clearing] world state reset (reload the page for a fresh visit)');
      },
    };
    return () => {
      delete w.__clearing;
    };
  }, []);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!hasMoved) return;
    const t = window.setTimeout(() => setInstructionsGone(true), 5000);
    return () => window.clearTimeout(t);
  }, [hasMoved]);

  const toggleSound = useCallback(() => {
    if (!audioRef.current) audioRef.current = new ClearingAudio();
    const audio = audioRef.current;
    if (audio.isEnabled) {
      audio.disable();
      engineRef.current?.setAudio(null);
      setSoundOn(false);
    } else {
      void audio.enable().catch((err) => console.warn('[clearing] audio failed', err));
      engineRef.current?.setAudio(audio);
      setSoundOn(true);
    }
  }, []);

  const stepIn = useCallback(() => {
    setView('exploring');
    setShowHelp(false);
    engineRef.current?.setExploring(true);
  }, []);

  const openStill = useCallback(() => {
    engineRef.current?.setExploring(false);
    setStillReason('chosen');
    setView('still');
  }, []);

  const tryThreeD = useCallback(() => {
    setForced3D(true);
    setView('intro');
  }, []);

  const setMenu = useCallback((open:boolean) => {
    if(viewRef.current!=='exploring') return;
    showHelpRef.current=open;
    setShowHelp(open);
    const engine=engineRef.current;
    engine?.setPaused(open);
    if(!open && !touch) engine?.requestLock();
  },[touch]);

  useEffect(()=>{
    if(showHelp) menu.current?.querySelector('button')?.focus();
  },[showHelp]);

  useEffect(()=>{
    if (practice || !guide || showHelp || journalOpen || vision || view!=='exploring') return;
    const update=()=>{
      const engine=engineRef.current;
      if(!engine || !arrow.current || !range.current) return;
      const {angle,distance}=engine.bearing(guide);
      arrow.current.style.transform='rotate('+angle+'rad)';
      range.current.textContent=Math.ceil(distance)+' m';
      if ((guide==='bench'&&engine.atBench)||(guide==='grove'&&engine.atGrove)||(guide==='water' && engine.byWater) || (guide==='fire' && distance<3.7) || (guide==='table' && engine.atTable)
        || ((guide==='ship'||guide==='exit') && engine.atHatch)) setGuide(null);
    };
    update();
    const timer=window.setInterval(update,60);
    return ()=>window.clearInterval(timer);
  },[practice,guide,showHelp,journalOpen,vision,view]);

  const toggleCabin = useCallback(() => {
    const engine=engineRef.current;
    if(!engine?.setCabin(!inCabin)) return;
    if (!reducedMotion) containerRef.current?.animate([{opacity:0},{opacity:1}],{duration:380,easing:'ease-out'});
    setInCabin(!inCabin);
    setGuide(inCabin?'fire':'table');
    if(!touch && !engine.isLocked) engine.requestLock();
  },[inCabin,touch,reducedMotion]);

  const leaveVision = () => {
    setVision(false);
    engineRef.current?.setPaused(false);
    if (!touch) engineRef.current?.requestLock();
  };

  const changeLight = useCallback((value:boolean)=>{
    engineRef.current?.setMorning(value);
    setMorning(value);
  },[]);

  const reflect = useCallback(()=>{
    setShowHelp(false);
    engineRef.current?.setPaused(true);
    setPractice(true);
  },[]);

  const openJournal = useCallback(() => {
    if (viewRef.current !== 'exploring' || journalOpenRef.current) return;
    engineRef.current?.setPaused(true);
    setShowHelp(false);
    setJournalOpen(true);
  }, []);

  const closeJournal = useCallback((relock: boolean) => {
    if (releaseTimer.current !== null) {
      window.clearTimeout(releaseTimer.current);
      releaseTimer.current = null;
    }
    const engine = engineRef.current;
    setJournalOpen(false);
    if (!engine) return;
    engine.setPaused(false);
    if (releasePending.current) {
      releasePending.current = false;
      if (!inCabin) engine.releaseEmbers();
    }
    if (relock && !touch) engine.requestLock();
  }, [touch, inCabin]);

  const onEntrySaved = useCallback(() => {
    releasePending.current = true;
    if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current);
    releaseTimer.current = window.setTimeout(() => closeJournal(false), RELEASE_DELAY);
  }, [closeJournal]);

  useEffect(() => () => {
    if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current);
  }, []);

  const toggleSeat = useCallback(() => {
    const engine=engineRef.current;
    if (!engine) return;
    if(engine.atBench || engine.atGrove){ reflect();return; }
    if (engine.atHatch) { toggleCabin(); return; }
    if (inCabin) {
      if (engine.atTable) {
        engine.setPaused(true);
        setShowHelp(false);
        setVision(true);
      }
    } else engine.primaryAction();
  }, [inCabin,toggleCabin,reflect]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (practice || vision || e.metaKey || e.ctrlKey || e.altKey) return;
      if (journalOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          closeJournal(false);
        }
        return;
      }
      if (isEditableTarget(e.target) || e.repeat) return;
      if (viewRef.current==='exploring' && ['KeyM','KeyH','Tab','Escape'].includes(e.code)) {
        e.preventDefault();
        setMenu(!showHelpRef.current);
        return;
      }
      if (showHelpRef.current) {
        const items=Array.from(menu.current?.querySelectorAll<HTMLElement>('button,a')??[]);
        if (items.length && ['ArrowUp','ArrowDown','KeyS','KeyW'].includes(e.code)) {
          e.preventDefault();
          const index=items.indexOf(document.activeElement as HTMLElement);
          items[(index+(['ArrowUp','KeyW'].includes(e.code)?-1:1)+items.length)%items.length].focus();
        }
        return;
      }
      if(e.code==='KeyR' && viewRef.current==='exploring' && !inCabin){
        e.preventDefault();
        reflect();
      } else if (e.code === 'KeyF' && viewRef.current === 'exploring') {
        e.preventDefault();
        toggleSeat();
      } else if (e.code === 'KeyJ' && viewRef.current === 'exploring') {
        // Keep the keystroke from landing in the journal as it gains focus.
        e.preventDefault();
        openJournal();
      } else if (e.code === 'Enter' && viewRef.current === 'intro' && (support === 'ok' || forced3D)) stepIn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSound, stepIn, support, forced3D, closeJournal, openJournal, toggleSeat, setMenu, vision, practice, reflect, inCabin]);

  const cycleQuality = () => {
    setQuality((q) => (q === 'auto' ? 'high' : q === 'high' ? 'low' : 'auto'));
  };

  const moveInstructions = touch ? (
    <>
      <span>Hold the left side to walk</span>
      <span aria-hidden>·</span>
      <span>Drag the right side to look</span>
    </>
  ) : (
    <>
      <span>
        <kbd className="clearing-kbd">W</kbd> <kbd className="clearing-kbd">A</kbd>{' '}
        <kbd className="clearing-kbd">S</kbd> <kbd className="clearing-kbd">D</kbd> walk
      </span>
      <span aria-hidden>·</span>
      <span>mouse to look</span>
      <span aria-hidden>·</span><span>M for directions · R to reflect</span>
      <span aria-hidden>·</span>
      <span>
        <kbd className="clearing-kbd">Shift</kbd> wander faster
      </span>
      <span aria-hidden>·</span>
      <span>
        <kbd className="clearing-kbd">F</kbd> interact
      </span>
    </>
  );

  return (
    <div className="clearing-root">
      {view === 'still' ? (
        <ClearingStill />
      ) : (
        <div ref={containerRef} className="clearing-canvas" />
      )}
      <div className="clearing-vignette" />
      <div className="clearing-grain" />

      <div className="clearing-ui pointer-events-none absolute inset-0">
        {practice && <Practice place={inCabin?'bench':engineRef.current?.atGrove?'grove':'pond'} morning={morning} light={changeLight} close={()=>{
          setPractice(false);
          engineRef.current?.setPaused(false);
          if(!touch)engineRef.current?.requestLock();
        }}/>}
        {view === 'exploring' && !practice && !vision && !journalOpen && !showHelp && <>
          <button type="button" onClick={()=>setMenu(true)} className="clearing-button pointer-events-auto absolute right-4 top-4 rounded-full px-4 py-2 text-sm">
            {touch?'Menu':'M  ·  Menu'}
          </button>
          {guide && <div className="clearing-hint absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1 text-sm">
            <span ref={arrow} className="inline-block text-xl text-[#ffce84]">↑</span>
            {{grove:'Grove',bench:'Bench',water:'Pond',ship:'Ship',fire:'Fire',exit:'Exit',table:'Table'}[guide]} <span ref={range} />
          </div>}
        </>}

        {view === 'intro' && (
          <div className="clearing-intro-bg clearing-fade pointer-events-auto absolute inset-0 flex items-end justify-center px-6 pb-8 sm:pb-12">
            <div className="max-w-lg text-center">
              <div aria-hidden="true" style={{ width: 46, margin: '0 auto 12px' }}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 60" fill="#F6E6CD"><circle cx="32" cy="9" r="7"/><path d="M1 58 32 24 63 58 32 32Z"/></svg>
              </div>
              <h1 className="mb-3 font-normal" style={{ fontSize: 'clamp(28px, 6vw, 48px)', color: '#F6E6CD', letterSpacing: '0.34em', paddingLeft: '0.34em', lineHeight: 1.1 }}>
                AWAKE
              </h1>
              <p
                className="mb-6 text-base leading-relaxed text-[#f3eadb]/80 sm:text-lg"
                style={{ fontFamily: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif" }}
              >
                {returning
                  ? 'The fire is still going.'
                  : 'Someone left the fire going.'}
              </p>

              {support === 'slow' && !forced3D ? (
                <div className="mb-6 space-y-3">
                  <p className="text-sm text-[#f3eadb]/70">
                    This device may struggle with the 3D scene.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button type="button" onClick={tryThreeD} className="clearing-button clearing-button-primary rounded-full px-6 py-2.5">
                      Try it anyway
                    </button>
                    <button type="button" onClick={openStill} className="clearing-button rounded-full px-6 py-2.5">
                      Open the still view
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={stepIn}
                  autoFocus
                  className="clearing-button clearing-button-primary mb-6 rounded-full px-8 py-3 text-base"
                >
                  Step in
                </button>
              )}

              <div className="mb-6 flex flex-col items-center gap-2 text-sm text-[#f3eadb]/75">
                <button
                  type="button"
                  onClick={toggleSound}
                  className="clearing-button flex items-center gap-2 rounded-full px-4 py-2"
                  aria-pressed={soundOn}
                >
                  <SoundIcon on={soundOn} />
                  {soundOn ? 'Sound is on' : 'Turn on sound'}
                </button>
                <span className="text-xs text-[#f3eadb]/50">Best with headphones.</span>
              </div>

              <div className="flex flex-wrap justify-center gap-x-2 gap-y-1 text-xs text-[#f3eadb]/60">
                {moveInstructions}
              </div>

              {(support === 'ok' || forced3D) && (
                <button
                  type="button"
                  onClick={openStill}
                  className="mt-6 text-xs text-[#f3eadb]/45 underline decoration-dotted underline-offset-4 hover:text-[#f3eadb]/70"
                >
                  Scene running slowly? Open a still view instead
                </button>
              )}
            </div>
          </div>
        )}

        {vision && <MasterVision exit={leaveVision} />}
        {view === 'exploring' && inCabin && !vision && !journalOpen && !showHelp && (
          <div className="absolute inset-x-0 bottom-[7%] text-center text-sm text-[#e8fff4]">
            {interaction==='Open workbench' || interaction==='Open Master Vision' || interaction==='Exit ship' ?
              <button type="button" onClick={toggleSeat} className="pointer-events-auto rounded-full border border-[#82dbba] bg-[#06171b] px-5 py-3">
                {touch?'':'F  ·  '}{interaction}
              </button> : <span className="clearing-hint rounded-full px-5 py-3">Walk to the stars or the amber exit</span>}
          </div>
        )}

        {whisper && !practice && !inCabin && !showHelp && (
          <div
            className="clearing-whisper-wrap absolute inset-x-0 flex justify-center px-6"
            style={{ opacity: whisperShown ? 1 : 0 }}
            aria-live="polite"
          >
            <p className={`clearing-whisper is-${whisper.kind}`}>{whisper.text}</p>
          </div>
        )}

        {view === 'exploring' && !practice && !inCabin && !journalOpen && !showHelp && seatState === 'walking' && (interaction || nearSeat) && (
          <div className={`absolute inset-x-0 flex justify-center px-4 ${instructionsGone ? 'bottom-10' : 'bottom-24'}`}>
            {touch ? (
              <button
                type="button"
                onClick={toggleSeat}
                className="clearing-seat-prompt clearing-button pointer-events-auto rounded-full px-5 py-2.5 text-sm"
              >
                {interaction ?? 'Sit by the fire'}
              </button>
            ) : (
              <div className="clearing-seat-prompt rounded-full px-4 py-2 text-sm text-[#f7ecdc]">
                <kbd className="clearing-kbd">F</kbd> <span className="text-[#f3eadb]/60">·</span>{' '}
                {interaction ?? 'Sit by the fire'}
              </div>
            )}
          </div>
        )}

        {view === 'exploring' && !practice && !inCabin && !journalOpen && !showHelp && seatState === 'seated' && (
          <div className="absolute inset-x-0 bottom-10 flex justify-center px-4">
            {touch ? (
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={reflect} className="clearing-button pointer-events-auto rounded-full px-4 py-2 text-sm">Reflect</button>
                <button
                  type="button"
                  onClick={openJournal}
                  className="clearing-seat-prompt clearing-button pointer-events-auto rounded-full px-5 py-2.5 text-sm"
                >
                  Open journal
                </button>
                <button
                  type="button"
                  onClick={toggleSeat}
                  className="clearing-seat-prompt clearing-button pointer-events-auto rounded-full px-5 py-2.5 text-sm"
                >
                  Stand up
                </button>
              </div>
            ) : (
              <div className="clearing-seat-prompt flex items-center gap-2 rounded-full px-4 py-2 text-sm text-[#f7ecdc]">
                <span>
                  <kbd className="clearing-kbd">R</kbd> reflect · <kbd className="clearing-kbd">J</kbd> journal
                </span>
                <span className="text-[#f3eadb]/40" aria-hidden>·</span>
                <span className="text-[#f3eadb]/75">
                  <kbd className="clearing-kbd">F</kbd> stand
                </span>
              </div>
            )}
          </div>
        )}

        {journalOpen && (
          <JournalPanel onClose={() => closeJournal(true)} onSaved={onEntrySaved} />
        )}

        {view === 'exploring' && !practice && !inCabin && !instructionsGone && !showHelp && !journalOpen && seatState === 'walking' && (
          <div
            className="absolute inset-x-0 bottom-6 flex justify-center px-4 transition-opacity duration-1000"
            style={{ opacity: hasMoved ? 0 : 1 }}
          >
            <div className="clearing-hint flex flex-wrap justify-center gap-x-2 gap-y-1 rounded-2xl px-4 py-2 text-xs text-[#f3eadb]/80 sm:text-sm">
              {moveInstructions}
            </div>
          </div>
        )}

        {view === 'exploring' && showHelp && (
          <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-[#03101c99] p-4 backdrop-blur-sm">
            <div ref={menu} role="dialog" aria-modal="true" aria-label="Game menu" className="clearing-hint max-h-full w-full max-w-sm overflow-y-auto rounded-3xl p-6 text-center">
              <h2 className="mb-2 text-3xl">{inCabin?'Aboard the ship':'The Clearing'}</h2>
              <p className="mb-4 text-sm text-[#eedfc9]">{inCabin?'The amber doorway on the left of the table leads outside.':'Follow the trail lights from the fire to the amber hatch.'}</p>
              <div className="flex flex-col gap-2 [&>*]:rounded-full [&>*]:px-4 [&>*]:py-2 [&>*:focus]:outline-2 [&>*:focus]:outline-amber-200">
                <button type="button" className="clearing-button" onClick={()=>setMenu(false)}>Resume</button>
                {(interaction==='Exit ship' || interaction==='Enter the ship') ?
                  <button className="clearing-button" onClick={()=>{setMenu(false);toggleCabin()}}>{interaction}</button> :
                  <button className="clearing-button" onClick={()=>{setGuide(inCabin?'exit':'ship');setMenu(false)}}>{inCabin?'Guide me to the exit':'Guide me to the ship'}</button>}
                <button className="clearing-button" onClick={()=>{setGuide(inCabin?'table':'fire');setMenu(false)}}>{inCabin?'Find the navigation table':'Find the fire'}</button>
                {inCabin?<button className="clearing-button" onClick={()=>{setGuide('bench');setMenu(false)}}>Find the workbench</button>:<button className="clearing-button" onClick={()=>{setGuide('grove');setMenu(false)}}>Find the prayer grove</button>}
                {!inCabin && <>
                  <button className="clearing-button" onClick={()=>{setGuide('water');setMenu(false)}}>Find the pond</button>
                  <button className="clearing-button" onClick={reflect}>Reflect · morning, evening or week</button>
                  <button className="clearing-button" onClick={()=>{changeLight(!morning);setMenu(false)}}>{morning?'Bring back the stars':'Watch the sunrise'}</button>
                </>}
                {guide && <button className="clearing-button" onClick={()=>{setGuide(null);setMenu(false)}}>Hide directions</button>}
                <button className="clearing-button" onClick={openJournal}>Journal</button>
                <button className="clearing-button flex items-center justify-center gap-2" onClick={toggleSound}><SoundIcon on={soundOn}/>{soundOn?'Sound on':'Sound off'}</button>
                <button className="clearing-button" onClick={cycleQuality}>Quality · {QUALITY_LABELS[quality]}</button>
                <a href="/" className="clearing-button">Leave the Clearing</a>
              </div>
              <p className="mt-4 text-xs leading-relaxed">{touch?'Drag left to walk and right to look. Tap a prompt to interact.':'WASD to walk · Mouse to look · F to interact · M for menu · ↑ ↓ and Enter to choose'}</p>
            </div>
          </div>
        )}

        {view === 'still' && (
          <div className="clearing-fade pointer-events-auto absolute inset-x-0 top-16 flex justify-center px-6 sm:top-20">
            <div className="clearing-hint max-w-md rounded-2xl px-5 py-4 text-center text-sm text-[#f3eadb]/85">
              <p className="mb-3">
                {stillReason === 'unsupported' &&
                  'This browser can’t run the 3D clearing, so here is a quiet view of it. Sound still works.'}
                {stillReason === 'error' && 'The 3D scene couldn’t start on this device. Here is a quiet view instead.'}
                {stillReason === 'lost' && 'The graphics driver interrupted the scene. You can sit here, or try again.'}
                {stillReason === 'chosen' && 'A still view of the clearing. Sound still works.'}
              </p>
              {support !== 'none' && (
                <button type="button" onClick={tryThreeD} className="clearing-button rounded-full px-4 py-1.5">
                  Return to the 3D clearing
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" strokeLinejoin="round" />
      {on ? (
        <>
          <path d="M16.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
          <path d="M19 6a8.5 8.5 0 0 1 0 12" strokeLinecap="round" />
        </>
      ) : (
        <path d="M17 9l5 6M22 9l-5 6" strokeLinecap="round" />
      )}
    </svg>
  );
}
