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
  const [locked, setLocked] = useState(false);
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
  const seatStateRef = useRef(seatState);
  seatStateRef.current = seatState;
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
        onLockChange: setLocked,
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

  const toggleCabin = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || journalOpenRef.current || viewRef.current !== 'exploring' || engine.seatState!=='walking') return;
    setShowHelp(false);
    if (!inCabin && !engine.atHatch) {
      engine.goToHatch();
    } else {
      if (!inCabin) engine.primaryAction();
      engine.setCabin(!inCabin);
      setInCabin(!inCabin);
    }
    if (!touch && !engine.isLocked) engine.requestLock();
  }, [inCabin, touch]);

  const leaveVision = () => {
    setVision(false);
    engineRef.current?.setPaused(false);
    if (!touch) engineRef.current?.requestLock();
  };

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
    if (inCabin) {
      if (engine.atTable) {
        engine.setPaused(true);
        setShowHelp(false);
        setVision(true);
      }
    } else if(engine.atHatch && interaction==='Enter the ship') toggleCabin();
    else engine.primaryAction();
  }, [inCabin,toggleCabin,interaction]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (vision || e.metaKey || e.ctrlKey || e.altKey) return;
      if (journalOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          closeJournal(false);
        }
        return;
      }
      if (isEditableTarget(e.target) || e.repeat) return;
      const seated = seatStateRef.current === 'seated' || seatStateRef.current === 'sitting';
      if (e.code === 'KeyM') toggleSound();
      else if (e.code === 'KeyC') toggleCabin();
      else if (e.code === 'KeyH' || e.key === '?') setShowHelp((v) => !v);
      else if (e.code === 'Escape') {
        if (showHelpRef.current) setShowHelp(false);
        else if (inCabin && !locked) toggleCabin();
        else if (seated && !locked) engineRef.current?.stand();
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
  }, [toggleSound, stepIn, support, forced3D, closeJournal, openJournal, toggleSeat, toggleCabin, inCabin, locked, vision]);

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
      <span aria-hidden>·</span><span>C to find the ship</span>
      <span aria-hidden>·</span>
      <span>
        <kbd className="clearing-kbd">Shift</kbd> wander faster
      </span>
      <span aria-hidden>·</span>
      <span>
        <kbd className="clearing-kbd">Esc</kbd> free the cursor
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
        {view === 'exploring' && !journalOpen && !showHelp && (
          <div className="pointer-events-auto absolute left-3 top-14 flex flex-col gap-2 text-xs sm:left-5 sm:top-16 sm:flex-row sm:text-sm">
            {seatState==='walking' && <button type="button" onClick={toggleCabin} className="clearing-button rounded-full px-3 py-1.5" aria-pressed={inCabin}>
              {inCabin ? 'Leave ship' : interaction==='Enter the ship' ? 'Enter ship' : 'Go to ship'}
            </button>}
            {<button type="button" onClick={openJournal} className="clearing-button rounded-full px-3 py-1.5">Journal</button>}
          </div>
        )}
        <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-2 text-xs sm:right-5 sm:top-5 sm:text-sm">
          <button
            type="button"
            onClick={toggleSound}
            className="clearing-button flex items-center gap-2 rounded-full px-3 py-1.5"
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
          >
            <SoundIcon on={soundOn} />
            <span>{soundOn ? 'Sound on' : 'Sound off'}</span>
          </button>
          {view !== 'still' && (
            <button
              type="button"
              onClick={cycleQuality}
              className="clearing-button rounded-full px-3 py-1.5"
              title="Visual quality"
            >
              {QUALITY_LABELS[quality]}
            </button>
          )}
          {view === 'exploring' && (
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="clearing-button rounded-full px-3 py-1.5"
              aria-expanded={showHelp}
              aria-label="How to move"
            >
              ?
            </button>
          )}
        </div>

        <a
          href="/"
          className="clearing-button pointer-events-auto absolute left-3 top-3 rounded-full px-3 py-1.5 text-xs no-underline sm:left-5 sm:top-5 sm:text-sm"
        >
          ← Awake
        </a>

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
                <span className="text-xs text-[#f3eadb]/50">Best with headphones. Press M anytime.</span>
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
            {interaction==='Open Master Vision' ?
              <button type="button" onClick={toggleSeat} className="pointer-events-auto rounded-full border border-[#82dbba] bg-[#06171b] px-5 py-3">
                {touch?'':'F  ·  '}Open Master Vision
              </button> : <span className="clearing-hint rounded-full px-5 py-3">Walk toward the stars</span>}
          </div>
        )}

        {whisper && !inCabin && (
          <div
            className="clearing-whisper-wrap absolute inset-x-0 flex justify-center px-6"
            style={{ opacity: whisperShown ? 1 : 0 }}
            aria-live="polite"
          >
            <p className={`clearing-whisper is-${whisper.kind}`}>{whisper.text}</p>
          </div>
        )}

        {view === 'exploring' && !inCabin && !journalOpen && !showHelp && seatState === 'walking' && (interaction || nearSeat) && (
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

        {view === 'exploring' && !inCabin && !journalOpen && !showHelp && seatState === 'seated' && (
          <div className="absolute inset-x-0 bottom-10 flex justify-center px-4">
            {touch ? (
              <div className="flex gap-3">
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
                  <kbd className="clearing-kbd">J</kbd> journal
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

        {view === 'exploring' && !inCabin && !instructionsGone && !showHelp && !journalOpen && seatState === 'walking' && (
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
          <div className="pointer-events-auto absolute inset-0 flex items-center justify-center px-6">
            <div className="clearing-hint max-w-sm rounded-2xl px-6 py-5 text-sm text-[#f3eadb]/85">
              <h2 className="mb-3 text-base font-medium text-[#fbf2e4]">Moving around</h2>
              {touch ? (
                <ul className="space-y-1.5">
                  <li>Hold and drag on the left half of the screen to walk.</li>
                  <li>Drag on the right half to look around.</li>
                  <li>Walk up to a log by the fire to sit and write.</li>
                </ul>
              ) : (
                <ul className="space-y-1.5">
                  <li><kbd className="clearing-kbd">W A S D</kbd> or arrow keys to walk</li>
                  <li>Move the mouse to look. Click the scene to resume after Esc.</li>
                  <li><kbd className="clearing-kbd">Q</kbd> <kbd className="clearing-kbd">E</kbd> or ← → to turn without a mouse</li>
                  <li><kbd className="clearing-kbd">Shift</kbd> to wander faster</li>
                  <li><kbd className="clearing-kbd">F</kbd> near a log to sit by the fire, again to stand, or to look at something closely</li>
                  <li><kbd className="clearing-kbd">J</kbd> to open your journal</li>
                  <li><kbd className="clearing-kbd">C</kbd> go to the ship or leave it</li>
                  <li><kbd className="clearing-kbd">Esc</kbd> to free the cursor, then to stand</li>
                </ul>
              )}
              <ul className="mt-3 space-y-1.5 text-[#f3eadb]/65">
                <li><kbd className="clearing-kbd">M</kbd> sound on or off</li>
                <li><kbd className="clearing-kbd">H</kbd> show or hide this</li>
              </ul>
              <div className="mt-4 flex gap-3">
                <button type="button" onClick={() => setShowHelp(false)} className="clearing-button rounded-full px-4 py-1.5">
                  Back to the fire
                </button>
                <button type="button" onClick={openStill} className="clearing-button rounded-full px-4 py-1.5 text-[#f3eadb]/70">
                  Still view
                </button>
              </div>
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
