'use client';

import { useCallback, useMemo, useState, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PCScene, { type CameraRequest } from './PCScene';
import { RGBController, type RGBSettings } from './RGBController';
import { ComponentSelector } from '@/components/builder/ComponentSelector';
import { CompatibilityDisplay } from '@/components/builder/CompatibilityDisplay';
import { DeltaBadge, PriceHistoryChart } from '@/components/builder/PriceHistory';
import { PRICE_SNAPSHOT, PRICE_SOURCES } from '@/lib/catalog';
import { componentTypes, multiSelectLimits, summarizeBuild } from '@/lib/build-utils';
import type { Build, BuildComponent } from '@/lib/store';
import { ASSEMBLY_STEPS, describeSpecs, placeParts } from './assembly';
import { EXPLODED_VIEW, FOCUS, VIEWS, type CameraView } from './layout';

interface PCBuilderProps {
  selectedComponents?: Build['components'];
  onComponentSelect?: (type: keyof Build['components'], component: any) => void;
  onSave?: () => void;
  saving?: boolean;
  error?: string;
  saveControls?: ReactNode;
  starterControl?: ReactNode;
  saveLabel?: string;
}

const VIEW_LABELS: Record<keyof typeof VIEWS, string> = { overview: '3/4', glass: 'Side', front: 'Front', top: 'Top', rear: 'Rear' };

export function PCBuilder3D({ selectedComponents = {}, onComponentSelect, onSave, saving, error, saveControls, starterControl, saveLabel = 'Save Build' }: PCBuilderProps) {
  const [isExploded, setIsExploded] = useState(false);
  const [rgbSettings, setRgbSettings] = useState<RGBSettings>({ mode: 'static', color: '#00ff88', intensity: 1 });
  const [powerOn, setPowerOn] = useState(false);
  const [effects, setEffects] = useState(true);
  useEffect(()=>{ if(window.matchMedia('(max-width: 768px), (prefers-reduced-motion: reduce)').matches) setEffects(false); },[]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [assemblyStep, setAssemblyStep] = useState<number | null>(null);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);

  const summary = summarizeBuild(selectedComponents);
  const placed = useMemo(() => placeParts(selectedComponents), [selectedComponents]);
  const inspected = placed.find(p => p.id === selectedId) ?? null;

  const moveCamera = useCallback((view: CameraView) => setCameraRequest(prev => ({ view, nonce: (prev?.nonce ?? 0) + 1 })), []);

  // Group duplicate RAM sticks / drives in the summary ("2× Trident Z5").
  const summaryRows = useMemo(() => componentTypes.flatMap(type => {
    const value = selectedComponents[type];
    const list: BuildComponent[] = Array.isArray(value) ? value : value ? [value] : [];
    const groups = new Map<string, { part: BuildComponent; count: number }>();
    list.forEach(part => {
      const g = groups.get(part._id);
      if (g) g.count++; else groups.set(part._id, { part, count: 1 });
    });
    return Array.from(groups.values()).map(g => ({ type, ...g }));
  }), [selectedComponents]);

  const goToStep = (step: number | null) => {
    setAssemblyStep(step);
    setSelectedId(null);
    if (step == null) return moveCamera(VIEWS.overview);
    setIsExploded(false);
    const type = ASSEMBLY_STEPS[step].type;
    moveCamera(type === 'finish' ? VIEWS.overview : FOCUS[type]);
    setPowerOn(type === 'finish');
  };

  const removeInspected = () => {
    if (!inspected) return;
    const value = selectedComponents[inspected.type];
    if (Array.isArray(value)) {
      const index = Number(inspected.id.split('-')[1]);
      const next = value.filter((_, i) => i !== index);
      onComponentSelect?.(inspected.type, next.length ? next : null);
    } else {
      onComponentSelect?.(inspected.type, null);
    }
    setSelectedId(null);
  };

  const step = assemblyStep != null ? ASSEMBLY_STEPS[assemblyStep] : null;
  const stepMissing = step && step.type !== 'finish' && !summaryRows.some(r => r.type === step.type);
  const overflow = placed.filter(p => !p.fits);

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-slate-950 to-background">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4 bg-card/75 backdrop-blur-lg">
        <Link href="/" className="font-bold">PC Builder</Link>
        <span className="text-sm text-muted-foreground">Select parts to assemble your PC</span>
        <Link href="/profile" className="text-sm underline">My builds</Link>
      </header>
      <main className="grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[300px_minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-4 lg:max-h-[calc(100dvh-100px)] lg:overflow-y-auto">
          <Card className="p-4">
            <h2 className="font-bold">Components</h2>
            <Tabs defaultValue="cpu">
              <TabsList className="grid h-auto w-full grid-cols-4 gap-1">
                {componentTypes.map(type => <TabsTrigger key={type} value={type} className="px-1 text-[10px] uppercase">{type === 'motherboard' ? 'Board' : type}</TabsTrigger>)}
              </TabsList>
              {componentTypes.map(type => (
                <TabsContent key={type} value={type}>
                  <ComponentSelector
                    type={type}
                    maxCount={multiSelectLimits[type]}
                    selected={selectedComponents[type]}
                    onSelect={part => onComponentSelect?.(type, part)}
                  />
                </TabsContent>
              ))}
            </Tabs>
          </Card>
          <RGBController onRGBChange={setRgbSettings} />
        </div>

        <div className="order-first flex min-w-0 flex-col gap-3 lg:order-none">
          <Card className="relative h-[400px] sm:h-[480px] overflow-hidden p-0 lg:h-auto lg:min-h-[600px] lg:flex-1">
            <PCScene
              components={selectedComponents}
              isExploded={isExploded}
              powerOn={powerOn}
              rgbSettings={rgbSettings}
              selectedId={selectedId}
              onSelectPart={setSelectedId}
              assemblyStep={assemblyStep}
              cameraRequest={cameraRequest}
              effects={effects}
            />

            {/* camera presets */}
            <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1" role="group" aria-label="Camera views">
              {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map(key => (
                <Button key={key} size="sm" variant="secondary" className="h-7 bg-black/50 px-2 text-xs text-white backdrop-blur hover:bg-black/70" onClick={() => moveCamera(VIEWS[key])}>
                  {VIEW_LABELS[key]}
                </Button>
              ))}
            </div>

            {/* scene toggles */}
            <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1">
              <Button size="sm" className="h-7 text-xs" variant={isExploded ? 'default' : 'secondary'} disabled={assemblyStep != null} onClick={() => { setIsExploded(!isExploded); moveCamera(isExploded ? VIEWS.overview : EXPLODED_VIEW); }}>
                {isExploded ? 'Collapse view' : 'Exploded view'}
              </Button>
              <Button size="sm" className="h-7 text-xs" variant={assemblyStep != null ? 'default' : 'secondary'} onClick={() => goToStep(assemblyStep == null ? 0 : null)}>
                {assemblyStep != null ? 'Exit guided build' : 'Guided build'}
              </Button>
              <Button size="sm" className="h-7 text-xs" variant="secondary" aria-pressed={effects} onClick={() => setEffects(!effects)}>
                Effects: {effects ? 'High' : 'Low'}
              </Button>
            </div>

            {/* part inspector */}
            {inspected && (
              <div className="absolute bottom-3 left-3 z-10 w-[min(320px,calc(100%-24px))] rounded-lg border border-white/10 bg-black/70 p-3 text-white shadow-lg backdrop-blur" role="dialog" aria-label="Part details">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wide text-emerald-300">
                      {inspected.type}{inspected.mount === 'm2' ? ` · M.2 slot ${inspected.slot + 1}` : inspected.mount === 'bay' ? ` · Bay ${inspected.slot + 1}` : inspected.type === 'ram' ? ` · DIMM ${['A1', 'A2', 'B1', 'B2'][inspected.slot]}` : ''}
                    </p>
                    <p className="truncate font-semibold">{inspected.part.brand} {inspected.part.model}</p>
                  </div>
                  <button className="text-white/60 hover:text-white" aria-label="Close details" onClick={() => setSelectedId(null)}>✕</button>
                </div>
                <ul className="mt-1 space-y-0.5 text-xs text-white/80">
                  {describeSpecs(inspected.part).map(line => <li key={line}>{line}</li>)}
                </ul>
                <div className="mt-1 flex items-center gap-2">
                  <p className="text-sm font-semibold text-emerald-300">${inspected.part.price.toLocaleString('en-US')}</p>
                  <DeltaBadge part={inspected.part} />
                </div>
                <div className="mt-1"><PriceHistoryChart part={inspected.part} height={110} dark /></div>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => moveCamera(FOCUS[inspected.type] ?? VIEWS.overview)}>Focus</Button>
                  <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={removeInspected}>Remove</Button>
                </div>
              </div>
            )}

            {/* guided assembly */}
            {step && (
              <div className="absolute bottom-3 right-3 z-10 w-[min(340px,calc(100%-24px))] rounded-lg border border-white/10 bg-black/75 p-3 text-white shadow-lg backdrop-blur" aria-live="polite">
                <div className="mb-2 h-1 overflow-hidden rounded bg-white/10">
                  <div className="h-full bg-emerald-400 transition-all" style={{ width: `${((assemblyStep! + 1) / ASSEMBLY_STEPS.length) * 100}%` }} />
                </div>
                <p className="text-[10px] uppercase tracking-wide text-emerald-300">Step {assemblyStep! + 1} of {ASSEMBLY_STEPS.length}</p>
                <p className="font-semibold">{step.title}</p>
                <p className="mt-1 text-xs text-white/80">{step.instructions}</p>
                {stepMissing && <p className="mt-2 text-xs text-amber-300">No {step.type} selected yet — pick one in the Components panel, or skip this step.</p>}
                <div className="mt-3 flex justify-between gap-2">
                  <Button size="sm" variant="secondary" className="h-7 text-xs" disabled={assemblyStep === 0} onClick={() => goToStep(assemblyStep! - 1)}>Back</Button>
                  {assemblyStep! < ASSEMBLY_STEPS.length - 1
                    ? <Button size="sm" className="h-7 text-xs" onClick={() => goToStep(assemblyStep! + 1)}>Next step</Button>
                    : <Button size="sm" className="h-7 text-xs" onClick={() => goToStep(null)}>Finish</Button>}
                </div>
              </div>
            )}
          </Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Drag to orbit · Scroll to zoom · Click a part for details · Illustrative models</p>
            <Button variant={powerOn ? 'default' : 'outline'} onClick={() => setPowerOn(!powerOn)}>{powerOn ? 'Power ON' : 'Power OFF'}</Button>
          </div>
        </div>

        <aside className="min-w-0 space-y-4 lg:max-h-[calc(100dvh-100px)] lg:overflow-y-auto">
          <Card className="p-4">
            <h2 className="font-bold">Build Summary</h2>
            {starterControl}
            {summaryRows.length ? summaryRows.map(({ type, part, count }) => (
              <div key={type + part._id} className="border-b pb-3 text-sm">
                <p className="text-xs uppercase text-muted-foreground">{type}</p>
                <p>{count > 1 && <span className="font-semibold">{count}× </span>}{part.brand} {part.model}</p>
                <p className="text-primary">${(part.price * count).toFixed(2)}</p>
              </div>
            )) : <p className="text-sm text-muted-foreground">No components selected yet</p>}
            <p className="font-bold">Total: ${summary.totalCost.toLocaleString('en-US')}</p>
            {summary.msrpCost > 0 && summary.msrpCost !== summary.totalCost && (
              <p className="text-xs text-muted-foreground">
                At launch MSRP: ${summary.msrpCost.toLocaleString('en-US')} ({summary.totalCost > summary.msrpCost ? '+' : ''}{Math.round((summary.totalCost / summary.msrpCost - 1) * 100)}% at snapshot)
              </p>
            )}
            {overflow.length > 0 && <p className="mt-2 text-xs text-amber-500">{overflow.length} part(s) have no free slot and aren&apos;t shown in 3D.</p>}
          </Card>
          <CompatibilityDisplay compatibility={summary.compatibility} />
          <Card className="p-4 text-sm">
            <h3 className="font-bold">Estimates</h3>
            <p>CPU score: {selectedComponents.cpu?.performanceScore ?? '—'}</p>
            <p>GPU score: {selectedComponents.gpu?.performanceScore ?? '—'}</p>
            <p>Memory: {(selectedComponents.ram ?? []).reduce((sum, r) => sum + (r.specs?.capacity ?? 0), 0) || '—'} GB</p>
            <p>Storage: {(selectedComponents.storage ?? []).reduce((sum, s) => sum + (s.specs?.capacity ?? 0), 0) || '—'} TB</p>
            <p>Power draw: {summary.estimatedWatts}W</p>
            <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Price methodology & sources</summary><p className="pt-2">US street prices, {PRICE_SNAPSHOT} snapshot; monthly history is estimated from these trackers: {PRICE_SOURCES.map((s, i) => <span key={s.url}>{i ? ', ' : ''}<a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}. Scores are relative, not benchmarks.</p></details>
          </Card>
          {saveControls}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button onClick={onSave} disabled={saving || !summaryRows.length} className="w-full">{saving ? 'Saving...' : saveLabel}</Button>
        </aside>
      </main>
    </div>
  );
}
export default PCBuilder3D;
