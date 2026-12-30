'use client';

import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls, ContactShadows, Environment, Grid, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer, Outline, Select, Selection, ToneMapping, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { Build } from '@/lib/store';
import type { RGBSettings } from './RGBController';
import {
  ATX_CABLE, CPUModel, CaseModel, Cable, CoolerModel, GPUModel, M2Model, MotherboardModel, PSUModel, RamModel, SataDriveModel, gpuCable,
} from './parts';
import { BOARD, BOARD_FACE_Z, DRIVE_BAYS, M2_SLOTS, PCIE_Y, PSU, RAM_SLOT_X, RAM_Y, SOCKET, VIEWS, type CameraView, type Vec3 } from './layout';
import { ASSEMBLY_STEPS, placeParts, stepIndexOf, type PlacedPart } from './assembly';

export interface CameraRequest { view: CameraView; nonce: number }

interface SceneProps {
  components?: Build['components'];
  isExploded?: boolean;
  powerOn?: boolean;
  rgbSettings?: RGBSettings;
  /** Id of the part being inspected (see `placeParts`). */
  selectedId?: string | null;
  onSelectPart?: (id: string | null) => void;
  /** Guided assembly: index into ASSEMBLY_STEPS, or null when off. */
  assemblyStep?: number | null;
  cameraRequest?: CameraRequest | null;
  /** Bloom, outlines, tone mapping. Turn off on slow devices. */
  effects?: boolean;
}

const DEFAULT_RGB: RGBSettings = { mode: 'static', color: '#00ff88', intensity: 1 };

/* ------------------------------------------------------------------ */
/* Animated, clickable wrapper for every installed part                */
/* ------------------------------------------------------------------ */

interface InstalledPartProps {
  id: string;
  position: Vec3;
  /** Where the part flies in from, relative to `position`. */
  entry: Vec3;
  /** Offset applied in exploded view. */
  explode: Vec3;
  isExploded: boolean;
  highlighted: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  children: ReactNode;
}

function InstalledPart({ id, position, entry, explode, isExploded, highlighted, onHover, onSelect, children }: InstalledPartProps) {
  const group = useRef<THREE.Group>(null);
  const start = useMemo(() => new THREE.Vector3(position[0] + entry[0], position[1] + entry[1], position[2] + entry[2]), []); // eslint-disable-line react-hooks/exhaustive-deps
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    target.set(...position);
    if (isExploded) target.add(new THREE.Vector3(...explode));
    const dt = Math.min(delta, 0.1);
    g.position.x = THREE.MathUtils.damp(g.position.x, target.x, 5, dt);
    g.position.y = THREE.MathUtils.damp(g.position.y, target.y, 5, dt);
    g.position.z = THREE.MathUtils.damp(g.position.z, target.z, 5, dt);
    const s = THREE.MathUtils.damp(g.scale.x, 1, 6, dt);
    g.scale.setScalar(s);
  });
  const stop = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.stopPropagation();
  return (
    <group
      ref={group}
      position={start}
      scale={0.85}
      onPointerOver={e => { stop(e); onHover(id); document.body.style.cursor = 'pointer'; }}
      onPointerOut={e => { stop(e); onHover(null); document.body.style.cursor = ''; }}
      onClick={e => { stop(e); onSelect(id); }}
    >
      <Select enabled={highlighted}>{children}</Select>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Camera + lighting helpers                                           */
/* ------------------------------------------------------------------ */

function CameraRig({ request }: { request?: CameraRequest | null }) {
  const controls = useThree(state => state.controls) as unknown as { setLookAt?: (...args: [number, number, number, number, number, number, boolean]) => void } | null;
  const aspect = useThree(state => state.size.width / Math.max(1, state.size.height));
  // Presets are framed for a wide canvas; back the camera off on tall/narrow screens so the case stays in frame.
  const pullBack = Math.min(1.7, Math.max(1, 1.3 / aspect));
  useEffect(() => {
    if (!controls?.setLookAt) return;
    const { position: p, target: t } = request?.view ?? VIEWS.overview;
    const k = pullBack;
    controls.setLookAt(t[0] + (p[0] - t[0]) * k, t[1] + (p[1] - t[1]) * k, t[2] + (p[2] - t[2]) * k, t[0], t[1], t[2], !!request);
  }, [controls, request, pullBack]);
  return null;
}

/** Soft light inside the case that takes on the RGB colour when powered. */
function InteriorGlow({ settings, powerOn }: { settings: RGBSettings; powerOn: boolean }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }, delta) => {
    const l = light.current;
    if (!l) return;
    if (settings.mode === 'rainbow') l.color.setHSL((clock.elapsedTime * 0.15) % 1, 1, 0.6);
    else l.color.set(settings.color);
    l.intensity = THREE.MathUtils.damp(l.intensity, powerOn ? 1.6 * settings.intensity : 0, 3, delta);
  });
  return <pointLight ref={light} position={[0.2, 0.1, 0.1]} distance={3.2} decay={1.6} intensity={0} />;
}

function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={2.2} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[8, 3, 1]} />
      <Lightformer form="rect" intensity={1.4} position={[5, 1, 2]} rotation-y={-Math.PI / 2} scale={[4, 6, 1]} color="#dbeafe" />
      <Lightformer form="rect" intensity={0.8} position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} color="#a5b4fc" />
    </Environment>
  );
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

function partTransform(p: PlacedPart, components: Build['components']): { position: Vec3; entry: Vec3; explode: Vec3 } {
  switch (p.type) {
    case 'case': return { position: [0, 0, 0], entry: [0, 1.2, 0], explode: [0, 0, 0] };
    case 'psu': return { position: PSU.position, entry: [-0.4, 0, 2.2], explode: [0, -0.3, 1.25] };
    case 'motherboard': return { position: BOARD.center, entry: [0, 0.3, 2.0], explode: [0, 0, 0.35] };
    case 'cpu': return { position: [SOCKET[0], SOCKET[1], BOARD_FACE_Z + 0.033], entry: [0, 0.6, 1.4], explode: [0, 0.35, 1.05] };
    case 'cooler': return { position: [SOCKET[0], SOCKET[1], BOARD_FACE_Z + 0.02], entry: [0, 0.9, 2.2], explode: [0, 0.55, 1.5] };
    case 'gpu': return { position: [-0.98, PCIE_Y, BOARD_FACE_Z], entry: [0, 0.1, 2.5], explode: [0, -0.25, 1.3] };
    case 'ram': return { position: [RAM_SLOT_X[p.slot], RAM_Y, BOARD_FACE_Z], entry: [0, 1.0, 1.4], explode: [(p.slot - 1.5) * 0.16, 0.35, 1.25] };
    case 'storage':
      return p.mount === 'm2'
        ? { position: M2_SLOTS[p.slot], entry: [0.3, 0, 1.4], explode: [0, 0, 0.8 + p.slot * 0.08] }
        : { position: DRIVE_BAYS[p.slot], entry: [0, 0, 1.8], explode: [0.35, -0.15, 1.3] };
  }
  void components;
  return { position: [0, 0, 0], entry: [0, 0, 0], explode: [0, 0, 0] };
}

function SceneContents({
  components, isExploded, powerOn, rgbSettings, selectedId, onSelectPart, assemblyStep,
}: Required<Pick<SceneProps, 'components' | 'isExploded' | 'powerOn' | 'rgbSettings'>> & Pick<SceneProps, 'selectedId' | 'onSelectPart' | 'assemblyStep'>) {
  const [hovered, setHovered] = useState<string | null>(null);
  const placed = useMemo(() => placeParts(components), [components]);
  const assembling = assemblyStep != null;
  const currentType = assembling ? ASSEMBLY_STEPS[assemblyStep!]?.type : null;
  const visible = (p: PlacedPart) => p.fits && (!assembling || stepIndexOf(p.type) <= assemblyStep!);
  const lit = { settings: rgbSettings, powerOn };
  const finishIndex = ASSEMBLY_STEPS.length - 1;
  const showCables = !isExploded && (!assembling || assemblyStep! >= finishIndex);

  const model = (p: PlacedPart) => {
    switch (p.type) {
      case 'case': return <CaseModel part={p.part} {...lit} />;
      case 'psu': return <PSUModel part={p.part} {...lit} />;
      case 'motherboard': return <MotherboardModel part={p.part} {...lit} />;
      case 'cpu': return <CPUModel part={p.part} />;
      case 'cooler': return <CoolerModel part={p.part} {...lit} />;
      case 'gpu': return <GPUModel part={p.part} {...lit} />;
      case 'ram': return <RamModel part={p.part} {...lit} phase={p.slot * 0.12} />;
      case 'storage': return p.mount === 'm2' ? <M2Model part={p.part} /> : <SataDriveModel part={p.part} />;
    }
  };

  return (
    <>
      {placed.filter(visible).map(p => {
        const t = partTransform(p, components);
        const highlighted = selectedId === p.id || hovered === p.id || (currentType === p.type && p.type !== 'case');
        return (
          // Keyed by part id + model so swapping a part re-plays the install animation.
          <InstalledPart key={`${p.id}:${p.part._id}`} id={p.id} {...t} isExploded={isExploded} highlighted={highlighted}
            onHover={setHovered} onSelect={id => onSelectPart?.(id)}>
            {model(p)}
          </InstalledPart>
        );
      })}
      {showCables && components.psu && components.motherboard && <Cable points={ATX_CABLE} radius={0.03} />}
      {showCables && components.psu && components.gpu && <Cable points={gpuCable(components.gpu.specs?.length)} radius={0.02} />}
    </>
  );
}

/** Shows a friendly message instead of crashing the page when WebGL is unavailable. */
class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <p className="p-6 text-sm text-muted-foreground">3D preview requires WebGL, which isn&apos;t available in this browser. You can still select and save parts.</p>;
    return this.props.children;
  }
}

export function PCScene({
  components = {}, isExploded = false, powerOn = false, rgbSettings = DEFAULT_RGB,
  selectedId = null, onSelectPart, assemblyStep = null, cameraRequest = null, effects = true,
}: SceneProps) {
  const hasParts = Object.values(components).some(value => (Array.isArray(value) ? value.length : value));
  const start = VIEWS.overview;
  return (
    <div className="relative h-full w-full" aria-label="Interactive 3D preview of selected PC parts">
      <WebGLBoundary>
      <Canvas
        dpr={effects ? [1, 2] : 1}
        gl={{ antialias: effects, toneMapping: THREE.ACESFilmicToneMapping }}
        camera={{ position: start.position, fov: 40, near: 0.05, far: 60 }}
        onPointerMissed={() => onSelectPart?.(null)}
        fallback={<p className="p-6">3D preview requires WebGL. You can still select and save parts.</p>}
      >
        <color attach="background" args={['#0a0e16']} />
        <fog attach="fog" args={['#0a0e16', 9, 20]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[4, 6, 5]} intensity={2.2} />
        <directionalLight position={[-4, 2, -3]} intensity={1.1} color="#7aa2ff" />
        <InteriorGlow settings={rgbSettings} powerOn={powerOn} />
        <StudioEnvironment />

        <Selection>
          {effects && (
            <EffectComposer autoClear={false} multisampling={4}>
              <Outline blur edgeStrength={5} visibleEdgeColor={0x34d399} hiddenEdgeColor={0x0f5132} width={1024} pulseSpeed={assemblyStep != null ? 0.5 : 0} />
              <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.95} luminanceSmoothing={0.2} />
              <ToneMapping />
              <Vignette offset={0.25} darkness={0.55} />
            </EffectComposer>
          )}
          <SceneContents components={components} isExploded={isExploded} powerOn={powerOn} rgbSettings={rgbSettings}
            selectedId={selectedId} onSelectPart={onSelectPart} assemblyStep={assemblyStep} />
        </Selection>

        <ContactShadows position={[0, -1.249, 0]} scale={6} blur={2.4} opacity={0.65} far={2.6} resolution={512} />
        <Grid position={[0, -1.25, 0]} args={[10, 10]} cellSize={0.25} sectionSize={1} cellColor="#1c2433" sectionColor="#2f3d55" fadeDistance={14} infiniteGrid />
        <CameraControls makeDefault minDistance={1} maxDistance={13} maxPolarAngle={Math.PI * 0.62} dollySpeed={0.6} />
        <CameraRig request={cameraRequest} />
      </Canvas>
      </WebGLBoundary>
      {!hasParts && <p className="pointer-events-none absolute bottom-6 left-0 w-full text-center text-sm text-slate-300">Choose components to see your assembly</p>}
    </div>
  );
}
export default PCScene;
