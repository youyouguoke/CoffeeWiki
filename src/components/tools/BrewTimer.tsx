import { useEffect, useMemo, useRef, useState } from 'react';
import { trackEvent } from '../../lib/analytics';
import { validateTimerStages, type TimerPreset, type TimerStage } from '../../lib/recipe-timing';

export type { TimerPreset, TimerStage };

type TimerState = 'idle' | 'running' | 'paused' | 'completed';

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function fmtMin(s: number) {
  return `${Math.round(s / 60)}m`;
}

function beep(ctx: AudioContext) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.15, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.25);
}

export default function BrewTimer({ presets }: { presets: TimerPreset[] }) {
  const [presetKey, setPresetKey] = useState(presets[0]?.key ?? 'custom');
  const [stages, setStages] = useState<TimerStage[]>(presets[0]?.stages ?? [{ name: 'Bloom', duration_s: 30 }]);
  const [state, setState] = useState<TimerState>('idle');
  const [elapsed, setElapsed] = useState(0); // seconds, float
  const [muted, setMuted] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);
  const [wakeSupported, setWakeSupported] = useState(false);
  const [wakeActive, setWakeActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const startRef = useRef<number>(0); // timestamp when (re)started
  const accRef = useRef<number>(0); // accumulated seconds before current run
  const audioRef = useRef<AudioContext | null>(null);
  const lastStageRef = useRef<number>(-1);

  const total = useMemo(() => stages.reduce((a, s) => a + (s.duration_s || 0), 0), [stages]);
  const bounds = useMemo(() => {
    let acc = 0;
    return stages.map((s) => {
      acc += s.duration_s || 0;
      return acc;
    });
  }, [stages]);

  // Expected completion range for presets with configurable wait stages (e.g. French press 9:00–12:00).
  const completionRange = useMemo(() => {
    const lo = stages.reduce((a, s) => a + (s.min_duration_s ?? (s.duration_s || 0)), 0);
    const hi = stages.reduce((a, s) => a + (s.max_duration_s ?? (s.duration_s || 0)), 0);
    return lo !== hi ? { min: lo, max: hi } : null;
  }, [stages]);

  const stageErrors = useMemo(() => validateTimerStages(stages), [stages]);

  const activeIdx = useMemo(() => {
    if (state === 'completed') return stages.length - 1;
    const i = bounds.findIndex((b) => elapsed < b);
    return i === -1 ? stages.length - 1 : i;
  }, [bounds, elapsed, stages.length, state]);

  useEffect(() => {
    if (state !== 'running') return;
    const t = setInterval(() => {
      const e = accRef.current + (Date.now() - startRef.current) / 1000;
      if (e >= total && total > 0) {
        setElapsed(total);
        setState('completed');
        if (!muted && audioRef.current) { beep(audioRef.current); setTimeout(() => audioRef.current && beep(audioRef.current), 300); }
        trackEvent('timer_complete', { tool_name: 'brew_timer', preset: presetKey });
        return;
      }
      setElapsed(e);
    }, 200);
    return () => clearInterval(t);
  }, [state, total, muted, presetKey]);

  // stage-change beep
  useEffect(() => {
    if (state !== 'running') return;
    if (lastStageRef.current !== -1 && lastStageRef.current !== activeIdx && !muted && audioRef.current) {
      beep(audioRef.current);
    }
    lastStageRef.current = activeIdx;
  }, [activeIdx, state, muted]);

  // Screen Wake Lock: keep the display on during active brews where supported.
  useEffect(() => {
    setWakeSupported('wakeLock' in navigator && navigator.wakeLock !== undefined);
  }, []);

  useEffect(() => {
    if (!wakeSupported) return;
    let cancelled = false;

    const releaseLock = async () => {
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      setWakeActive(false);
      if (lock) {
        try { await lock.release(); } catch { /* already released */ }
      }
    };

    const requestLock = async () => {
      if (document.visibilityState !== 'visible' || wakeLockRef.current) return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          try { await lock.release(); } catch { /* no-op */ }
          return;
        }
        wakeLockRef.current = lock;
        setWakeActive(true);
        lock.addEventListener('release', () => {
          if (wakeLockRef.current === lock) wakeLockRef.current = null;
          setWakeActive(false);
        });
      } catch {
        // OS may deny wake lock (e.g. low battery or background tab).
        setWakeActive(false);
      }
    };

    const shouldHold = keepAwake && (state === 'running' || state === 'paused');
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && shouldHold) void requestLock();
      else void releaseLock();
    };

    if (shouldHold) void requestLock();
    else void releaseLock();

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseLock();
    };
  }, [keepAwake, state, wakeSupported]);

  const ensureAudio = () => {
    if (!audioRef.current) {
      try {
        audioRef.current = new AudioContext();
      } catch { /* audio unavailable */ }
    }
  };

  const start = () => {
    if (stageErrors.length > 0) return;
    ensureAudio();
    startRef.current = Date.now();
    accRef.current = 0;
    lastStageRef.current = -1;
    setElapsed(0);
    setState('running');
    trackEvent('timer_start', { tool_name: 'brew_timer', preset: presetKey });
    if (presetKey !== 'custom') {
      trackEvent('recipe_timer_start', { tool_name: 'brew_timer', recipe_slug: presetKey });
    }
  };
  const pause = () => {
    accRef.current = elapsed;
    setState('paused');
  };
  const resume = () => {
    startRef.current = Date.now();
    setState('running');
  };
  const reset = () => {
    accRef.current = 0;
    lastStageRef.current = -1;
    setElapsed(0);
    setState('idle');
  };

  const applyPreset = (key: string) => {
    const p = presets.find((x) => x.key === key);
    if (!p) return;
    setPresetKey(key);
    setStages(p.stages.map((s) => ({ ...s })));
    reset();
  };

  // Apply ?preset=<recipe-slug> from a recipe's "Start Brew Timer" action
  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('preset');
    if (key && presets.some((p) => p.key === key)) {
      applyPreset(key);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStage = (i: number, patch: Partial<TimerStage>) => {
    setStages((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    if (state !== 'idle') reset();
  };
  const addStage = () => {
    setStages((prev) => [...prev, { name: `Stage ${prev.length + 1}`, duration_s: 30 }]);
    if (state !== 'idle') reset();
  };
  const removeStage = (i: number) => {
    setStages((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : prev));
    if (state !== 'idle') reset();
  };

  const stageState = (i: number): 'done' | 'active' | 'todo' =>
    state === 'completed' || bounds[i] <= elapsed ? 'done' : i === activeIdx ? 'active' : 'todo';

  const progress = total > 0 ? Math.min(1, elapsed / total) : 0;

  return (
    <div className="card overflow-hidden">
      {/* Preset picker */}
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1 bg-surface-container p-1 rounded-t-xl" role="tablist" aria-label="Timer preset">
          {presets.map((p) => (
            <button key={p.key} role="tab" aria-selected={presetKey === p.key} onClick={() => applyPreset(p.key)}
              className={`flex-1 min-w-[110px] min-h-[44px] px-4 rounded-lg font-label-caps text-label-caps uppercase tracking-wider transition-colors ${
                presetKey === p.key ? 'bg-primary-container text-surface-bright' : 'text-on-surface-variant hover:bg-surface-container-high'
              }`}>
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Clock + controls */}
        <div className="p-space-lg flex flex-col items-center justify-center bg-oat-milk">
          <p className="font-label-mono-sm text-label-mono-sm uppercase tracking-wider text-text-muted mb-2">
            {state === 'idle' ? 'Ready' : state === 'running' ? `Stage ${activeIdx + 1} of ${stages.length}` : state === 'paused' ? 'Paused' : 'Complete'}
          </p>
          <p className={`font-label-numeric tnum text-[72px] leading-none font-medium ${state === 'completed' ? 'text-success' : 'text-primary-container'}`} aria-live="polite">
            {fmt(elapsed)}
          </p>
          <p className="mt-1 font-label-mono-sm text-label-mono-sm uppercase tracking-wider text-text-muted tnum">
            {completionRange
              ? `Est. finish ${fmt(completionRange.min)}–${fmt(completionRange.max)}`
              : `Total target ${fmt(total)}`}
          </p>

          {/* progress bar */}
          <div className="w-full max-w-xs h-2 rounded-full bg-surface-container-high mt-space-lg overflow-hidden" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full transition-[width] duration-200 ${state === 'completed' ? 'bg-success' : 'bg-caramel'}`} style={{ width: `${progress * 100}%` }} />
          </div>

          <div className="flex flex-wrap justify-center gap-2 mt-space-lg">
            {state === 'idle' && (
              <button onClick={start} disabled={stageErrors.length > 0} className="btn-primary min-w-[120px] disabled:opacity-50 disabled:cursor-not-allowed"><span className="material-symbols-outlined text-[16px]">play_arrow</span>Start</button>
            )}
            {state === 'running' && (
              <button onClick={pause} className="btn-primary min-w-[120px]"><span className="material-symbols-outlined text-[16px]">pause</span>Pause</button>
            )}
            {state === 'paused' && (
              <button onClick={resume} className="btn-primary min-w-[120px]"><span className="material-symbols-outlined text-[16px]">play_arrow</span>Resume</button>
            )}
            {(state === 'running' || state === 'paused' || state === 'completed') && (
              <button onClick={reset} className="btn-secondary">Reset</button>
            )}
            <button onClick={() => setMuted(!muted)} aria-pressed={muted} aria-label={muted ? 'Unmute stage sounds' : 'Mute stage sounds'} className="btn-secondary !px-3">
              <span className="material-symbols-outlined text-[18px]">{muted ? 'volume_off' : 'volume_up'}</span>
            </button>
            <button
              onClick={() => setKeepAwake(!keepAwake)}
              disabled={!wakeSupported}
              aria-pressed={keepAwake && wakeActive}
              aria-label={keepAwake ? 'Disable keep screen on' : 'Keep screen on'}
              title={wakeSupported ? 'Keep screen on while brewing' : 'Screen Wake Lock is not supported in this browser'}
              className="btn-secondary !px-3 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[18px]">{keepAwake && wakeActive ? 'light_mode' : 'light_off'}</span>
            </button>
          </div>
          <p className="mt-2 font-label-mono-sm text-label-mono-sm uppercase tracking-wider text-text-muted">
            {wakeSupported
              ? keepAwake ? (wakeActive ? 'Screen wake lock active' : 'Screen wake on (while timer runs)') : 'Screen wake off'
              : 'Screen wake lock not supported in this browser'}
          </p>
          {state === 'completed' && (
            <p className="mt-space-md inline-flex items-center gap-1 font-label-caps text-label-caps uppercase text-success">
              <span className="material-symbols-outlined text-[16px]">check_circle</span> Brew complete
            </p>
          )}
        </div>

        {/* Stage timeline */}
        <div className="p-space-lg">
          <div className="flex items-center justify-between mb-space-md">
            <h2 className="font-headline-sm text-headline-sm text-roasted-bean">Stages</h2>
            <button onClick={addStage} className="font-label-caps text-label-caps uppercase text-secondary hover:text-primary-container inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]">add</span> Add stage
            </button>
          </div>
          <ol className="space-y-2">
            {stages.map((s, i) => {
              const st = stageState(i);
              return (
                <li key={i} className={`rounded-lg border p-3 transition-colors ${st === 'active' && state !== 'idle' ? 'border-caramel bg-crema/20' : st === 'done' ? 'border-success/40 bg-success/5' : 'border-border-warm bg-surface-container-lowest'}`}>
                  <div className="flex items-center gap-2">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center font-label-mono-sm text-label-mono-sm shrink-0 ${
                      st === 'done' ? 'bg-success text-white' : st === 'active' && state !== 'idle' ? 'bg-caramel text-white' : 'bg-surface-container-high text-text-secondary'
                    }`}>
                      {st === 'done' ? <span className="material-symbols-outlined text-[14px]">check</span> : i + 1}
                    </span>
                    <input value={s.name} onChange={(e) => updateStage(i, { name: e.target.value })}
                      aria-label={`Stage ${i + 1} name`}
                      className="flex-1 min-w-0 bg-transparent font-headline-sm text-headline-sm text-primary-container focus:outline-none focus:bg-surface-container rounded px-1" />
                    <button onClick={() => removeStage(i)} aria-label={`Remove stage ${i + 1}`} className="text-text-muted hover:text-error transition-colors">
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 pl-8">
                    {s.duration_options_s && s.duration_options_s.length > 0 ? (
                      <div className="flex items-center gap-1 font-label-mono-sm text-label-mono-sm uppercase text-text-muted" role="group" aria-label={`Stage ${i + 1} wait duration`}>
                        {s.duration_options_s.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateStage(i, { duration_s: opt })}
                            aria-pressed={s.duration_s === opt}
                            className={`min-h-[36px] px-2.5 rounded-lg border tnum transition-colors ${s.duration_s === opt ? 'border-caramel bg-caramel text-white' : 'border-border-warm bg-surface-container-lowest hover:border-caramel'}`}
                          >
                            {fmtMin(opt)}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <label className="flex items-center gap-1 font-label-mono-sm text-label-mono-sm uppercase text-text-muted">
                        <input type="number" min={1} step={5} value={s.duration_s}
                          onChange={(e) => updateStage(i, { duration_s: Math.max(1, parseInt(e.target.value) || 0) })}
                          aria-label={`Stage ${i + 1} duration seconds`}
                          className="w-20 h-9 px-2 rounded-lg border border-border-warm bg-surface-container-lowest tnum font-label-numeric text-label-numeric focus:border-caramel focus:outline-none" />
                        sec
                      </label>
                    )}
                    <label className="flex items-center gap-1 font-label-mono-sm text-label-mono-sm uppercase text-text-muted">
                      <input type="number" min={0} step={5} value={s.water_g ?? ''} placeholder="—"
                        onChange={(e) => updateStage(i, { water_g: e.target.value === '' ? undefined : Math.max(0, parseInt(e.target.value) || 0) })}
                        aria-label={`Stage ${i + 1} cumulative water g (optional)`}
                        className="w-20 h-9 px-2 rounded-lg border border-border-warm bg-surface-container-lowest tnum font-label-numeric text-label-numeric focus:border-caramel focus:outline-none" />
                      g total
                    </label>
                    <span className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted tnum">ends {fmt(bounds[i])}</span>
                  </div>
                </li>
              );
            })}
          </ol>
          {stageErrors.length > 0 && (
            <div className="mt-space-md rounded-lg border border-error/40 bg-error/5 p-3 font-body-sm text-body-sm text-error" role="alert">
              {stageErrors.map((err) => <p key={err}>{err}</p>)}
            </div>
          )}
          <p className="mt-space-md font-body-sm text-body-sm text-text-muted">
            Timing uses wall-clock time and recovers accurately when you return to this tab. With screen wake enabled, supported browsers keep the display on while brewing; background tab suspension or OS battery limits can still interrupt timers.
          </p>
        </div>
      </div>
    </div>
  );
}
