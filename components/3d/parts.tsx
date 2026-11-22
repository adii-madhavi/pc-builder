'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { BuildComponent } from '@/lib/store';
import type { RGBSettings } from './RGBController';
import {
  BOARD, BOARD_FACE_Z, CASE, M2_SLOTS, PCIE_Y, PSU, RAM_SLOT_X, RAM_Y, SHROUD_TOP_Y, SOCKET, gpuLength, type Vec3,
} from './layout';

/* ------------------------------------------------------------------ */
/* Shared primitives                                                   */
/* ------------------------------------------------------------------ */

interface BoxProps {
  size: Vec3;
  position?: Vec3;
  rotation?: Vec3;
  color?: string;
  metalness?: number;
  roughness?: number;
  radius?: number;
}

/** Metal/plastic block. `radius` gives a bevelled edge for hero surfaces. */
export function Block({ size, position = [0, 0, 0], rotation, color = '#252c38', metalness = 0.5, roughness = 0.45, radius }: BoxProps) {
  const material = <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />;
  if (radius) {
    return <RoundedBox args={size} radius={radius} smoothness={3} position={position} rotation={rotation}>{material}</RoundedBox>;
  }
  return <mesh position={position} rotation={rotation}><boxGeometry args={size} />{material}</mesh>;
}

export interface Lighting { settings: RGBSettings; powerOn: boolean }

/** Emissive material driven by the RGB controller (glows through bloom when powered). */
export function RGBMaterial({ settings, powerOn, phase = 0, offColor = '#30353f' }: Lighting & { phase?: number; offColor?: string }) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (!powerOn) {
      m.color.set(offColor);
      m.emissiveIntensity = 0;
      return;
    }
    const t = clock.elapsedTime;
    if (settings.mode === 'rainbow') m.color.setHSL((((t * 0.15 + phase) % 1) + 1) % 1, 1, 0.55);
    else m.color.set(settings.color);
    m.emissive.copy(m.color);
    const pulse = settings.mode === 'breathing'
      ? 0.2 + 0.8 * (Math.sin(t * 2) + 1) / 2
      : settings.mode === 'wave' ? 0.15 + 0.85 * (Math.sin(t * 3 - phase * Math.PI * 2) + 1) / 2 : 1;
    m.emissiveIntensity = settings.intensity * pulse * 1.8;
  });
  return <meshStandardMaterial ref={ref} color={offColor} toneMapped={false} roughness={0.35} />;
}

interface FanProps extends Lighting {
  position?: Vec3;
  rotation?: Vec3;
  size?: number;
  rgb?: boolean;
  phase?: number;
  frameColor?: string;
  bladeColor?: string;
  blades?: number;
}

/** Axial fan facing +z by default: square frame, RGB ring, swept blades, hub. */
export function Fan({ position, rotation, size = 0.42, rgb = true, phase = 0, frameColor = '#16181d', bladeColor = '#2b313b', blades = 7, settings, powerOn }: FanProps) {
  const rotor = useRef<THREE.Group>(null);
  const speed = useRef(0);
  useFrame((_, delta) => {
    // Spin up / spin down smoothly instead of snapping.
    speed.current = THREE.MathUtils.damp(speed.current, powerOn ? 14 : 0, 1.5, delta);
    if (rotor.current) rotor.current.rotation.z -= speed.current * delta;
  });
  const r = size / 2;
  const bladeShape = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(r * 0.55, r * 0.15, r * 0.82, r * 0.42);
    shape.quadraticCurveTo(r * 0.5, r * 0.62, r * 0.12, r * 0.38);
    shape.lineTo(0, 0);
    return shape;
  }, [r]);
  return (
    <group position={position} rotation={rotation}>
      {/* frame: four rails + corner posts */}
      {[[0, r - 0.012], [0, -r + 0.012]].map(([x, y], i) => <Block key={`h${i}`} size={[size, 0.024, 0.06]} position={[x, y, 0]} color={frameColor} metalness={0.2} roughness={0.7} />)}
      {[[r - 0.012, 0], [-r + 0.012, 0]].map(([x, y], i) => <Block key={`v${i}`} size={[0.024, size, 0.06]} position={[x, y, 0]} color={frameColor} metalness={0.2} roughness={0.7} />)}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r * 0.93, r * 0.93, 0.055, 40, 1, true]} />
        <meshStandardMaterial color={frameColor} side={THREE.DoubleSide} roughness={0.7} />
      </mesh>
      {rgb && (
        <mesh position={[0, 0, 0.026]}>
          <torusGeometry args={[r * 0.88, 0.011, 8, 48]} />
          <RGBMaterial settings={settings} powerOn={powerOn} phase={phase} />
        </mesh>
      )}
      <group ref={rotor}>
        {Array.from({ length: blades }, (_, i) => (
          <mesh key={i} rotation={[0.35, 0, (i * Math.PI * 2) / blades]} position={[0, 0, 0]}>
            <shapeGeometry args={[bladeShape]} />
            <meshStandardMaterial color={bladeColor} side={THREE.DoubleSide} roughness={0.5} transparent={rgb} opacity={rgb ? 0.85 : 1} />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 0.24, r * 0.24, 0.05, 24]} />
          <meshStandardMaterial color="#111318" metalness={0.4} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Case                                                                */
/* ------------------------------------------------------------------ */

/** Lets clicks pass through glass/mesh panels to the parts inside. */
const noRaycast = () => null;

/** Shared colour palette for black / white builds. */
export function palette(color?: string) {
  const white = color === 'white';
  return {
    white,
    panel: white ? '#c9ced6' : '#1b1f27',
    panelDark: white ? '#b8bec7' : '#151920',
    frame: white ? '#dfe3e8' : '#0f1216',
    fanFrame: white ? '#eef0f3' : '#16181d',
    fanBlade: white ? '#f5f6f8' : '#2b313b',
    trim: white ? '#c4c9d1' : '#3b4250',
  };
}

/** Perforated mesh look: dark backing + a grid of thin bars. */
function MeshPanel({ size, position, color }: { size: [number, number]; position: Vec3; color: string }) {
  const [d, h] = size;
  return (
    <group position={position}>
      <mesh raycast={noRaycast}>
        <boxGeometry args={[0.02, h, d]} />
        <meshStandardMaterial color="#07080a" transparent opacity={0.55} roughness={0.9} depthWrite={false} />
      </mesh>
      {Array.from({ length: Math.floor(h / 0.06) }, (_, i) => (
        <mesh key={i} position={[0.012, -h / 2 + 0.03 + i * 0.06, 0]} raycast={noRaycast}>
          <boxGeometry args={[0.006, 0.012, d]} />
          <meshStandardMaterial color={color} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

export function CaseModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const { width: W, height: H, depth: D } = CASE;
  const style: string = part.specs?.style ?? 'airflow';
  const c = palette(part.specs?.color);
  const frontFans: Vec3[] = style === 'classic' ? [[0.97, 0.45, 0.0], [0.97, -0.1, 0.0]] : [[0.97, 0.58, 0.0], [0.97, 0.1, 0.0], [0.97, -0.38, 0.0]];
  const glassFront = style === 'showcase';
  return (
    <group name={part.model}>
      {/* chassis: floor, roof, motherboard tray, rear wall */}
      <Block size={[W, 0.05, D]} position={[0, -H / 2 + 0.025, 0]} color={c.panel} />
      <Block size={[W, 0.05, D]} position={[0, H / 2 - 0.025, 0]} color={c.panelDark} />
      <Block size={[W, H, 0.03]} position={[0, 0, -D / 2 + 0.015]} color={c.panelDark} metalness={0.3} />
      <Block size={[0.03, H, D]} position={[-W / 2 + 0.015, 0, 0]} color={c.panel} />
      {/* top mesh vents */}
      {Array.from({ length: 9 }, (_, i) => <Block key={i} size={[1.6, 0.006, 0.04]} position={[-0.1, H / 2 + 0.002, -0.4 + i * 0.1]} color={c.white ? '#b9bec6' : '#0b0d11'} />)}
      {/* rear: I/O cut-out, expansion-slot covers */}
      <Block size={[0.006, 0.5, 0.18]} position={[-W / 2 + 0.034, 0.47, -0.3]} color="#0a0b0d" />
      {Array.from({ length: 7 }, (_, i) => <Block key={i} size={[0.006, 0.05, 0.42]} position={[-W / 2 + 0.034, -0.12 - i * 0.075, 0.0]} color={c.trim} />)}
      {/* cable-management grommets on the tray */}
      {[0.55, 0.15, -0.3].map(y => <Block key={y} size={[0.05, 0.22, 0.012]} position={[0.42, y, -D / 2 + 0.035]} color="#0b0c0f" radius={0.01} />)}

      {/* front panel by style */}
      {style === 'airflow' && <MeshPanel size={[D - 0.06, H - 0.1]} position={[W / 2 - 0.012, 0, 0]} color={c.white ? '#d9dce1' : '#20242b'} />}
      {style === 'wood' && (
        <group>
          <MeshPanel size={[D - 0.06, H - 0.1]} position={[W / 2 - 0.016, 0, 0]} color="#1e2026" />
          {Array.from({ length: 10 }, (_, i) => (
            <Block key={i} size={[0.03, H - 0.12, 0.05]} position={[W / 2 + 0.004, 0, -D / 2 + 0.1 + i * ((D - 0.2) / 9)]} color={i % 2 ? '#6b4a2f' : '#5b3d25'} metalness={0} roughness={0.8} />
          ))}
        </group>
      )}
      {style === 'classic' && (
        <group>
          <Block size={[0.03, H - 0.06, D - 0.04]} position={[W / 2 - 0.015, 0, 0]} color={c.panel} metalness={0.3} roughness={0.5} />
          <mesh position={[W / 2 + 0.003, 0, D / 2 - 0.12]}>
            <boxGeometry args={[0.006, H - 0.3, 0.025]} />
            <RGBMaterial settings={settings} powerOn={powerOn} phase={0.2} />
          </mesh>
        </group>
      )}
      {glassFront && (
        <mesh position={[W / 2 - 0.006, 0, 0]} renderOrder={10} raycast={noRaycast}>
          <boxGeometry args={[0.012, H - 0.06, D - 0.06]} />
          <meshStandardMaterial color="#9fb6cf" transparent opacity={0.06} roughness={0.05} metalness={0.2} depthWrite={false} />
        </mesh>
      )}

      {/* pillars + glass frame (showcase cases drop the front pillar for the panoramic look) */}
      <Block size={[0.04, H, 0.04]} position={[-W / 2 + 0.02, 0, D / 2 - 0.02]} color={c.frame} />
      {!glassFront && <Block size={[0.04, H, 0.04]} position={[W / 2 - 0.02, 0, D / 2 - 0.02]} color={c.frame} />}
      <Block size={[W, 0.04, 0.04]} position={[0, H / 2 - 0.02, D / 2 - 0.02]} color={c.frame} />
      <Block size={[W, 0.04, 0.04]} position={[0, -H / 2 + 0.02, D / 2 - 0.02]} color={c.frame} />
      {/* tempered glass side panel */}
      <mesh position={[0, 0, D / 2 - 0.002]} renderOrder={10} raycast={noRaycast}>
        <boxGeometry args={[W - 0.04, H - 0.04, 0.012]} />
        <meshStandardMaterial color="#9fb6cf" transparent opacity={0.05} roughness={0.05} metalness={0.2} envMapIntensity={0.25} depthWrite={false} />
      </mesh>
      {/* PSU shroud top + lip, with a vent strip */}
      <Block size={[W - 0.08, 0.03, D - 0.1]} position={[0, SHROUD_TOP_Y, -0.02]} color={c.panel} />
      <Block size={[W - 0.08, 0.07, 0.025]} position={[0, SHROUD_TOP_Y - 0.035, D / 2 - 0.08]} color={c.panel} />
      {Array.from({ length: 12 }, (_, i) => <Block key={i} size={[0.05, 0.004, 0.3]} position={[0.15 + i * 0.065, SHROUD_TOP_Y + 0.017, 0.05]} color="#07080a" />)}
      {/* feet */}
      {[[-0.85, -0.38], [-0.85, 0.38], [0.85, -0.38], [0.85, 0.38]].map(([x, z], i) => (
        <Block key={i} size={[0.2, 0.05, 0.12]} position={[x, -H / 2 - 0.025, z]} color="#0b0c0f" radius={0.02} />
      ))}
      {/* front I/O: power button + LED, USB-C, 2x USB-A */}
      <mesh position={[0.8, H / 2 + 0.006, 0.3]}>
        <cylinderGeometry args={[0.035, 0.035, 0.012, 24]} />
        <meshStandardMaterial color={powerOn ? '#7dd3fc' : '#2b3038'} emissive={powerOn ? '#38bdf8' : '#000'} emissiveIntensity={powerOn ? 3 : 0} toneMapped={!powerOn} />
      </mesh>
      {[0.12, 0.2, 0.28].map((x, i) => <Block key={x} size={[0.05, 0.004, i ? 0.018 : 0.012]} position={[0.72 - x, H / 2 + 0.003, 0.3]} color="#050505" />)}
      {/* intake + exhaust fans */}
      {frontFans.map((p, i) => <Fan key={i} position={p} rotation={[0, -Math.PI / 2, 0]} settings={settings} powerOn={powerOn} phase={i * 0.18} frameColor={c.fanFrame} bladeColor={c.fanBlade} />)}
      <Fan position={[-0.98, 0.58, 0.0]} rotation={[0, -Math.PI / 2, 0]} settings={settings} powerOn={powerOn} phase={0.6} frameColor={c.fanFrame} bladeColor={c.fanBlade} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Motherboard                                                         */
/* ------------------------------------------------------------------ */

export function MotherboardModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const [cx, cy] = BOARD.center;
  const local = (x: number, y: number, z = 0): Vec3 => [x - cx, y - cy, z];
  const tone: string = part.specs?.color ?? 'black';
  const pcb = ({ black: '#121418', gray: '#22262c', white: '#d6dae0', tan: '#1d1c1a' } as Record<string, string>)[tone] ?? '#121418';
  const sink = ({ black: '#2a2d33', gray: '#5a6068', white: '#eceef1', tan: '#8a7a5c' } as Record<string, string>)[tone] ?? '#2a2d33';
  const matx = part.specs?.formFactor === 'mATX';
  const face = BOARD.size[2] / 2;
  const m2Count = Math.min(M2_SLOTS.length, part.specs?.m2Slots ?? 4);
  return (
    <group>
      {/* mATX boards are shorter at the bottom */}
      <Block size={matx ? [BOARD.size[0], BOARD.size[1] - 0.3, BOARD.size[2]] : BOARD.size} position={matx ? [0, 0.15, 0] : [0, 0, 0]} color={pcb} metalness={0.25} roughness={0.6} />
      {/* subtle PCB traces */}
      {Array.from({ length: 6 }, (_, i) => <Block key={i} size={[0.9, 0.003, 0.002]} position={local(-0.4, -0.05 - i * 0.03, face + 0.001)} color="#2a3a3a" />)}
      {/* CPU socket */}
      <Block size={[0.26, 0.26, 0.025]} position={local(SOCKET[0], SOCKET[1], face + 0.012)} color="#3b3f47" metalness={0.7} />
      <Block size={[0.2, 0.2, 0.012]} position={local(SOCKET[0], SOCKET[1], face + 0.026)} color="#8a6d3b" metalness={0.8} roughness={0.3} />
      <Block size={[0.01, 0.24, 0.012]} position={local(SOCKET[0] + 0.15, SOCKET[1], face + 0.02)} color="#c0c4cc" metalness={0.9} />
      {/* VRM heatsinks */}
      <Block size={[0.5, 0.1, 0.09]} position={local(-0.47, 0.67, face + 0.045)} color={sink} metalness={0.85} roughness={0.3} radius={0.012} />
      <Block size={[0.1, 0.44, 0.09]} position={local(-0.76, 0.36, face + 0.045)} color={sink} metalness={0.85} roughness={0.3} radius={0.012} />
      {/* rear I/O shroud with RGB accent */}
      <Block size={[0.13, 0.46, 0.14]} position={local(-0.88, 0.47, face + 0.07)} color="#1b1d22" metalness={0.6} radius={0.015} />
      <mesh position={local(-0.88, 0.47, face + 0.142)}>
        <boxGeometry args={[0.02, 0.36, 0.004]} />
        <RGBMaterial settings={settings} powerOn={powerOn} phase={0.3} />
      </mesh>
      {/* chokes */}
      {[0, 1, 2, 3, 4].map(i => <Block key={i} size={[0.05, 0.04, 0.035]} position={local(-0.64 + i * 0.065, 0.585, face + 0.018)} color="#4a4d55" />)}
      {/* DIMM slots */}
      {RAM_SLOT_X.map((x, i) => <Block key={i} size={[0.022, 0.62, 0.03]} position={local(x, RAM_Y, face + 0.015)} color={i % 2 ? '#9aa1ab' : '#2f343d'} metalness={0.3} />)}
      {/* 24-pin ATX connector */}
      <Block size={[0.05, 0.2, 0.06]} position={local(0.245, 0.33, face + 0.03)} color="#1a1a1a" />
      {/* PCIe slots (primary is steel-reinforced) */}
      <Block size={[0.82, 0.03, 0.035]} position={local(-0.5, PCIE_Y, face + 0.017)} color="#b5bcc6" metalness={0.9} roughness={0.25} />
      <Block size={[0.82, 0.026, 0.03]} position={local(-0.5, -0.42, face + 0.015)} color="#2d3139" />
      {/* M.2 slot heatsink outlines (empty slots) */}
      {M2_SLOTS.slice(0, m2Count).map(([x, y], i) => <Block key={i} size={[0.31, 0.085, 0.004]} position={local(x, y, face + 0.002)} color="#2c3038" />)}
      {/* chipset heatsink + CMOS battery */}
      <Block size={[0.13, 0.16, 0.035]} position={local(0.22, -0.58, face + 0.018)} color={sink} metalness={0.85} roughness={0.3} radius={0.01} />
      <mesh position={local(0.18, -0.05, face + 0.006)} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.01, 24]} />
        <meshStandardMaterial color="#c9ced6" metalness={1} roughness={0.2} />
      </mesh>
      {/* SATA ports along the right edge */}
      {[0, 1, 2, 3].map(i => <Block key={i} size={[0.04, 0.03, 0.04]} position={local(0.27, -0.22 - i * 0.045, face + 0.02)} color="#25292f" />)}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* CPU                                                                 */
/* ------------------------------------------------------------------ */

export function CPUModel({ part }: { part: BuildComponent }) {
  const amd = part.brand === 'AMD';
  return (
    <group>
      <Block size={[0.19, 0.19, 0.01]} position={[0, 0, 0.005]} color="#1f5b3a" />
      <Block size={[0.16, 0.16, 0.018]} position={[0, 0, 0.018]} color="#c7ccd3" metalness={0.95} roughness={0.22} radius={0.006} />
      <Block size={[0.07, 0.012, 0.002]} position={[0, 0.03, 0.028]} color={amd ? '#e05a2a' : '#2f6fd6'} />
      <Block size={[0.05, 0.008, 0.002]} position={[0, 0.005, 0.028]} color="#6b7380" />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* CPU cooler: single/dual-tower air, or AIO liquid with a top radiator */
/* ------------------------------------------------------------------ */

const COOLER_TONES: Record<string, { fin: string; cap: string; fanFrame: string; fanBlade: string; hose: string }> = {
  brown: { fin: '#c9cfd6', cap: '#1f2228', fanFrame: '#5a3a2e', fanBlade: '#d8c3a5', hose: '#121316' },
  black: { fin: '#25282d', cap: '#121316', fanFrame: '#16181d', fanBlade: '#2b313b', hose: '#121316' },
  silver: { fin: '#c9cfd6', cap: '#2a2d33', fanFrame: '#16181d', fanBlade: '#2b313b', hose: '#121316' },
  white: { fin: '#e9ebee', cap: '#f4f5f7', fanFrame: '#eef0f3', fanBlade: '#f5f6f8', hose: '#e5e7eb' },
};

export function CoolerModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  if (part.specs?.kind === 'aio') return <AIOModel part={part} settings={settings} powerOn={powerOn} />;
  const tone = COOLER_TONES[part.specs?.color] ?? COOLER_TONES.silver;
  const depth = Math.min(0.85, (part.specs?.height ?? 160) / 200);
  const finsFrom = 0.09;
  const fins = Math.round((depth - finsFrom) / 0.018);
  const towers: number[] = (part.specs?.towers ?? 2) === 1 ? [0] : [-0.15, 0.15];
  const rgbFans = part.specs?.color === 'black' && part.brand !== 'Noctua' && part.brand !== 'be quiet!';
  return (
    <group>
      {/* cold plate + mounting bar */}
      <Block size={[0.15, 0.15, 0.03]} position={[0, 0, 0.045]} color="#c58a5a" metalness={0.95} roughness={0.25} />
      <Block size={[0.32, 0.04, 0.02]} position={[0, 0, 0.07]} color="#9aa0a8" metalness={0.9} />
      {/* heatpipes (nickel-black on black coolers) */}
      {towers.flatMap(t => [t - 0.02, t + 0.02]).flatMap(x => [-0.06, 0.06].map(y => (
        <mesh key={`${x}${y}`} position={[x, y, finsFrom + (depth - finsFrom) / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, depth - finsFrom + 0.04, 10]} />
          <meshStandardMaterial color={part.specs?.color === 'black' ? '#2a2c30' : '#d49a6a'} metalness={1} roughness={0.2} />
        </mesh>
      )))}
      {/* fin stacks + top caps */}
      {towers.map(x => (
        <group key={x}>
          {Array.from({ length: fins }, (_, i) => (
            <Block key={i} size={[0.17, 0.5, 0.006]} position={[x, 0, finsFrom + i * 0.018]} color={tone.fin} metalness={0.9} roughness={0.28} />
          ))}
          <Block size={[0.175, 0.505, 0.02]} position={[x, 0, depth + 0.005]} color={tone.cap} metalness={0.6} radius={0.006} />
        </group>
      ))}
      {/* digital temperature display (e.g. AK620 Digital) */}
      {part.specs?.display && (
        <mesh position={[0, 0, depth + 0.02]}>
          <boxGeometry args={[0.42, 0.12, 0.006]} />
          <RGBMaterial settings={settings} powerOn={powerOn} phase={0.4} offColor="#0b0c0e" />
        </mesh>
      )}
      {/* fans blow front-to-rear */}
      {(towers.length === 1 ? [0.11] : [0, 0.26]).map(x => (
        <Fan key={x} position={[x, 0, (finsFrom + depth) / 2]} rotation={[0, -Math.PI / 2, 0]} size={0.46} rgb={rgbFans}
          frameColor={tone.fanFrame} bladeColor={tone.fanBlade} settings={settings} powerOn={powerOn} phase={x} />
      ))}
    </group>
  );
}

/** AIO: pump block on the CPU, two hoses, radiator + fans under the case roof. */
function AIOModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const tone = COOLER_TONES[part.specs?.color] ?? COOLER_TONES.black;
  const L = (part.specs?.radiator ?? 360) / 200;
  const fanCount = Math.round(L / 0.6);
  const lit = !!(part.specs?.rgb || part.specs?.display);
  // Radiator sits under the roof, starting just inside the rear wall (coords are relative to the socket).
  const radX = -0.95 + L / 2 - SOCKET[0];
  const radY = CASE.height / 2 - 0.12 - SOCKET[1];
  const radZ = 0.37;
  const end = radX + L / 2;
  const hose = (k: number): Vec3[] => [[0.07, 0.03 * k, 0.12], [0.25, 0.12 + 0.03 * k, 0.28], [end - 0.3, radY - 0.3, radZ + 0.08 * k], [end - 0.06, radY - 0.06, radZ + 0.12 * k]];
  return (
    <group>
      {/* pump block */}
      <Block size={[0.15, 0.15, 0.03]} position={[0, 0, 0.045]} color="#c58a5a" metalness={0.95} roughness={0.25} />
      <mesh position={[0, 0, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.11, 0.1, 40]} />
        <meshStandardMaterial color={tone.cap} metalness={0.6} roughness={0.35} />
      </mesh>
      {/* pump cap: LCD screen / RGB ring / plain */}
      <mesh position={[0, 0, 0.162]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.006, 40]} />
        {lit ? <RGBMaterial settings={settings} powerOn={powerOn} phase={0.1} offColor="#101114" /> : <meshStandardMaterial color="#0e0f12" metalness={0.5} roughness={0.3} />}
      </mesh>
      {part.specs?.display && (
        <mesh position={[0, 0, 0.167]}>
          <ringGeometry args={[0.03, 0.05, 32, 1, 0, Math.PI * 1.4]} />
          <meshBasicMaterial color={powerOn ? '#ffffff' : '#222222'} toneMapped={false} />
        </mesh>
      )}
      {/* hoses */}
      <Cable points={hose(-1)} radius={0.022} color={tone.hose} />
      <Cable points={hose(1)} radius={0.022} color={tone.hose} />
      {/* radiator: end tanks + finned core + fans underneath */}
      <group position={[radX, radY, radZ]}>
        <Block size={[L, 0.13, 0.6]} color="#15171b" metalness={0.6} roughness={0.5} />
        {Array.from({ length: 28 }, (_, i) => <Block key={i} size={[0.012, 0.135, 0.58]} position={[-L / 2 + 0.08 + i * ((L - 0.16) / 27), 0, 0]} color="#2a2e35" metalness={0.8} />)}
        {[-L / 2 - 0.04, L / 2 + 0.04].map(x => <Block key={x} size={[0.08, 0.15, 0.62]} position={[x, 0, 0]} color={tone.cap} metalness={0.5} radius={0.01} />)}
        {Array.from({ length: fanCount }, (_, i) => (
          <Fan key={i} position={[-L / 2 + 0.3 + i * 0.6, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]} size={0.56} rgb={!!part.specs?.rgb}
            frameColor={tone.fanFrame} bladeColor={tone.fanBlade} settings={settings} powerOn={powerOn} phase={i * 0.2} />
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* RAM: rgb / royal (chrome) / dominator / heatspreader / low-profile   */
/* ------------------------------------------------------------------ */

const RAM_TONES: Record<string, { spreader: string; accent: string }> = {
  black: { spreader: '#1c1d21', accent: '#9aa1aa' },
  white: { spreader: '#e6e8ec', accent: '#c9ced6' },
  silver: { spreader: '#b9bfc8', accent: '#e6e9ed' },
  gray: { spreader: '#3a3f47', accent: '#6b7380' },
};

export function RamModel({ part, settings, powerOn, phase = 0 }: Lighting & { part: BuildComponent; phase?: number }) {
  const style: string = part.specs?.style ?? (/RGB/i.test(part.model) ? 'rgb' : 'heatspreader');
  const tone = RAM_TONES[part.specs?.color] ?? RAM_TONES.black;
  const h = style === 'lowprofile' ? 0.08 : style === 'dominator' ? 0.15 : 0.12; // height off the board
  const chrome = style === 'royal';
  return (
    <group>
      <Block size={[0.012, 0.56, 0.11]} position={[0, 0, 0.06]} color="#1b5c3c" />
      <Block size={[0.026, 0.55, h]} position={[0, 0, h / 2 + 0.015]} color={tone.spreader} metalness={chrome ? 1 : 0.8} roughness={chrome ? 0.08 : 0.3} radius={0.005} />
      {/* brand accent stripe */}
      {style !== 'lowprofile' && <Block size={[0.028, 0.46, 0.012]} position={[0, 0, h * 0.55]} color={tone.accent} metalness={0.9} roughness={0.2} />}
      {style === 'rgb' && (
        <mesh position={[0, 0, h + 0.03]}>
          <boxGeometry args={[0.022, 0.53, 0.025]} />
          <RGBMaterial settings={settings} powerOn={powerOn} phase={phase} offColor="#d6dbe2" />
        </mesh>
      )}
      {style === 'royal' && (
        // faceted "crystal" diffuser
        <mesh position={[0, 0, h + 0.03]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.02, 0.53, 0.02]} />
          <RGBMaterial settings={settings} powerOn={powerOn} phase={phase} offColor="#eef2f7" />
        </mesh>
      )}
      {style === 'dominator' && Array.from({ length: 11 }, (_, i) => (
        // individually addressable light pipes
        <mesh key={i} position={[0, -0.25 + i * 0.05, h + 0.025]}>
          <boxGeometry args={[0.02, 0.035, 0.02]} />
          <RGBMaterial settings={settings} powerOn={powerOn} phase={phase + i * 0.04} offColor="#cfd5dd" />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* GPU (anchored at the rear bracket, card extends toward the front)   */
/* ------------------------------------------------------------------ */

export function GPUModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const L = gpuLength(part.specs?.length);
  const white = part.specs?.color === 'white';
  const fe = /Founders/i.test(part.model);
  const shroud = white ? '#e6e8ec' : fe ? '#2a2d33' : '#1e2025';
  const accent = white ? '#c9ced6' : part.brand === 'NVIDIA' ? '#9aa1aa' : /AMD|Sapphire|PowerColor|XFX|ASRock/.test(part.brand) ? '#c0392b' : part.brand === 'Intel' ? '#3b82f6' : '#8a9099';
  const T = (part.specs?.slots ?? 2) >= 3 ? 0.24 : 0.17; // cooler thickness
  const fanCount = fe ? 2 : L > 1.05 ? 3 : 2;
  const fanSize = Math.min(0.42, (L / fanCount) * 0.92);
  const H = 0.48; // card height away from the board
  return (
    <group>
      {/* PCIe bracket with display outputs */}
      <Block size={[0.015, 0.06 + T - 0.17, H - 0.02]} position={[0.008, -0.03 - (T - 0.17) / 2, H / 2]} color="#c3c8cf" metalness={0.9} roughness={0.25} />
      {[0.12, 0.2, 0.28, 0.36].map(z => <Block key={z} size={[0.004, 0.02, 0.05]} position={[0, -0.045, z]} color="#0a0a0a" />)}
      {/* PCB + gold fingers */}
      <Block size={[L * 0.75, 0.012, H - 0.06]} position={[L * 0.4, -0.02, H / 2]} color="#14301f" />
      <Block size={[0.4, 0.004, 0.03]} position={[0.5, 0.01, 0.015]} color="#d4af37" metalness={1} roughness={0.25} />
      {/* backplate with a flow-through cut-out at the far end */}
      <Block size={[L, 0.012, H]} position={[L / 2, -0.004, H / 2]} color={white ? '#f1f3f6' : '#16181c'} metalness={0.75} roughness={0.35} radius={0.004} />
      <Block size={[L * 0.22, 0.004, H * 0.7]} position={[L * 0.86, 0.004, H / 2]} color="#050506" />
      {/* shroud */}
      <Block size={[L, T, H]} position={[L / 2, -0.025 - T / 2, H / 2]} color={shroud} metalness={0.7} roughness={0.35} radius={0.02} />
      <Block size={[L - 0.06, 0.012, 0.008]} position={[L / 2, -0.06, H + 0.001]} color={accent} metalness={0.9} roughness={0.2} />
      {/* heatsink fins visible along the glass-facing edge */}
      {Array.from({ length: Math.floor(L / 0.035) }, (_, i) => (
        <Block key={i} size={[0.006, T * 0.55, 0.004]} position={[0.05 + i * 0.035, -0.025 - T * 0.6, H + 0.002]} color={white ? '#c9ced6' : '#0c0d10'} />
      ))}
      {/* RGB light bar */}
      <mesh position={[L * 0.45, -0.035 - T * 0.2, H + 0.004]}>
        <boxGeometry args={[L * 0.55, 0.018, 0.006]} />
        <RGBMaterial settings={settings} powerOn={powerOn} phase={0.5} />
      </mesh>
      {/* 16-pin power connector */}
      <Block size={[0.07, 0.03, 0.025]} position={[L * 0.68, -0.025, H + 0.012]} color="#111" />
      {/* fans face down (Founders Edition: one at each end) */}
      {Array.from({ length: fanCount }, (_, i) => (
        <Fan key={i} position={[fe ? (i ? L * 0.82 : L * 0.18) : (L / fanCount) * (i + 0.5), -0.03 - T, H / 2]} rotation={[Math.PI / 2, 0, 0]} size={fanSize} rgb={false}
          settings={settings} powerOn={powerOn} blades={9} bladeColor={white ? '#f2f3f5' : '#20242b'} frameColor={shroud} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* PSU: ATX / SFX, black / white, OLED display, side connectors        */
/* ------------------------------------------------------------------ */

export function PSUModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const sfx = part.specs?.size === 'SFX';
  const [w, h, d]: Vec3 = sfx ? [0.5, 0.26, 0.5] : PSU.size;
  const white = part.specs?.color === 'white';
  const style: string = part.specs?.style ?? 'standard';
  const body = white ? '#e6e8ec' : '#1a1c20';
  const watts = part.specs?.wattage ?? 850;
  const bar = Math.min(1, watts / 1500);
  const sockets = Array.from({ length: watts >= 1200 ? 8 : 6 }, (_, i) => i);
  return (
    // SFX units sit in the rear-bottom corner of the ATX bay
    <group position={sfx ? [-(PSU.size[0] - w) / 2, -(PSU.size[1] - h) / 2, 0] : [0, 0, 0]}>
      <Block size={[w, h, d]} color={body} metalness={0.6} roughness={0.4} radius={0.015} />
      {/* side label facing the glass: wattage bar grows with capacity */}
      <Block size={[w * 0.75, h * 0.55, 0.004]} position={[0, 0.01, d / 2 + 0.002]} color={white ? '#d3d7de' : '#2a2e36'} />
      <Block size={[w * 0.6 * bar, 0.025, 0.004]} position={[-w * 0.3 + w * 0.3 * bar, 0.06, d / 2 + 0.005]} color={watts >= 1200 ? '#e5e7eb' : '#9ca3af'} />
      <Block size={[w * 0.3, 0.015, 0.004]} position={[0, 0.02, d / 2 + 0.005]} color="#64748b" />
      {style === 'premium' && (
        <mesh position={[0, -h / 2 + 0.03, d / 2 + 0.004]}>
          <boxGeometry args={[w * 0.85, 0.012, 0.004]} />
          <RGBMaterial settings={settings} powerOn={powerOn} phase={0.7} offColor={white ? '#c9ced6' : '#3a3f47'} />
        </mesh>
      )}
      {style === 'oled' && (
        <mesh position={[w * 0.22, -0.06, d / 2 + 0.006]}>
          <boxGeometry args={[0.16, 0.08, 0.004]} />
          <meshStandardMaterial color={powerOn ? '#7dd3fc' : '#050607'} emissive={powerOn ? '#38bdf8' : '#000000'} emissiveIntensity={powerOn ? 1.5 : 0} toneMapped={!powerOn} />
        </mesh>
      )}
      {/* modular sockets: on the glass side for "Shift" units, otherwise on the front face */}
      {sockets.map(i => style === 'shift'
        ? <Block key={i} size={[0.05, 0.07, 0.004]} position={[-w / 2 + 0.08 + (i % 4) * 0.075, i < 4 ? -0.08 : 0.06, d / 2 + 0.006]} color="#0c0c0c" />
        : <Block key={i} size={[0.004, 0.05, 0.07]} position={[w / 2 + 0.002, -0.06 + (i % 2) * 0.08, -d / 2 + 0.1 + Math.floor(i / 2) * ((d - 0.2) / (sockets.length / 2 - 1))]} color="#0c0c0c" />)}
      {/* bottom intake grille */}
      <mesh position={[0, -h / 2 - 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.04, Math.min(w, d) * 0.4, 32]} />
        <meshStandardMaterial color="#0a0a0a" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

export function M2Model({ part }: { part: BuildComponent }) {
  const label = part.brand === 'Samsung' ? '#e2e8f0' : part.brand === 'WD Black' ? '#111827' : '#475569';
  const gen5 = part.specs?.gen === 5;
  return (
    <group>
      <Block size={[0.3, 0.075, 0.006]} color="#0f172a" />
      <Block size={[0.26, 0.068, 0.012]} position={[0.01, 0, 0.008]} color="#16191f" metalness={0.8} roughness={0.35} />
      <Block size={[0.12, 0.03, 0.002]} position={[0.03, 0, 0.015]} color={label} />
      {/* Gen5 drives ship with a finned heatsink */}
      {gen5 && Array.from({ length: 7 }, (_, i) => <Block key={i} size={[0.26, 0.006, 0.04]} position={[0.01, -0.03 + i * 0.01, 0.034]} color="#3a3f47" metalness={0.9} roughness={0.3} />)}
      <Block size={[0.02, 0.06, 0.006]} position={[-0.155, 0, 0]} color="#d4af37" metalness={1} />
    </group>
  );
}

export function SataDriveModel({ part }: { part: BuildComponent }) {
  const hdd = part.specs?.type === 'HDD';
  const size: Vec3 = hdd ? [0.36, 0.085, 0.56] : [0.3, 0.035, 0.42];
  return (
    <group>
      <Block size={size} color={hdd ? '#5b6370' : '#1f2329'} metalness={0.8} roughness={0.35} radius={0.006} />
      <Block size={[size[0] * 0.7, 0.002, size[2] * 0.5]} position={[0, size[1] / 2 + 0.001, 0.02]} color={hdd ? '#d4dae2' : '#e2e8f0'} />
      <Block size={[size[0] * 0.3, 0.002, size[2] * 0.12]} position={[0, size[1] / 2 + 0.002, -0.06]} color={hdd ? '#3a7d44' : '#111827'} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Cables (drawn once both ends are installed)                         */
/* ------------------------------------------------------------------ */

export function Cable({ points, radius = 0.028, color = '#0e0f12' }: { points: Vec3[]; radius?: number; color?: string }) {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, 48, radius, 10, false);
  }, [points, radius]);
  return <mesh geometry={geometry}><meshStandardMaterial color={color} roughness={0.85} /></mesh>;
}

export const ATX_CABLE: Vec3[] = [
  [-0.27, -0.88, 0.1], [0.3, -0.82, 0.05], [0.42, -0.4, -0.15], [0.4, 0.2, -0.3], [0.29, 0.33, BOARD_FACE_Z + 0.04],
];

export const gpuCable = (lengthMm?: number): Vec3[] => {
  const x = -0.98 + gpuLength(lengthMm) * 0.68;
  return [[-0.27, -0.95, 0.2], [x - 0.05, -0.7, 0.4], [x, -0.42, 0.42], [x, PCIE_Y - 0.03, BOARD_FACE_Z + 0.5]];
};
