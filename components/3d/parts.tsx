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

export function CaseModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const { width: W, height: H, depth: D } = CASE;
  const panel = '#1b1f27';
  const frontFans: Vec3[] = [[0.98, 0.58, 0.0], [0.98, 0.1, 0.0], [0.98, -0.38, 0.0]];
  return (
    <group name={part.model}>
      {/* chassis panels */}
      <Block size={[W, 0.05, D]} position={[0, -H / 2 + 0.025, 0]} color={panel} />
      <Block size={[W, 0.05, D]} position={[0, H / 2 - 0.025, 0]} color="#151920" />
      {/* top mesh vents */}
      {Array.from({ length: 9 }, (_, i) => <Block key={i} size={[1.5, 0.006, 0.04]} position={[-0.1, H / 2 + 0.002, -0.4 + i * 0.1]} color="#0b0d11" />)}
      <Block size={[W, H, 0.03]} position={[0, 0, -D / 2 + 0.015]} color="#232935" metalness={0.3} />
      <Block size={[0.03, H, D]} position={[-W / 2 + 0.015, 0, 0]} color={panel} />
      {/* rear expansion-slot covers */}
      {Array.from({ length: 7 }, (_, i) => <Block key={i} size={[0.006, 0.05, 0.42]} position={[-W / 2 + 0.034, -0.12 - i * 0.075, 0.0]} color="#3b4250" />)}
      {/* front: dark perforated panel so the intake fans glow through */}
      <mesh position={[W / 2 - 0.012, 0, 0]} raycast={noRaycast}>
        <boxGeometry args={[0.024, H - 0.1, D - 0.04]} />
        <meshStandardMaterial color="#0c0e12" transparent opacity={0.55} roughness={0.9} depthWrite={false} />
      </mesh>
      {/* pillars + glass frame */}
      {[[-W / 2 + 0.02, 0], [W / 2 - 0.02, 0]].map(([x], i) => <Block key={i} size={[0.04, H, 0.04]} position={[x, 0, D / 2 - 0.02]} color="#0f1216" />)}
      <Block size={[W, 0.04, 0.04]} position={[0, H / 2 - 0.02, D / 2 - 0.02]} color="#0f1216" />
      <Block size={[W, 0.04, 0.04]} position={[0, -H / 2 + 0.02, D / 2 - 0.02]} color="#0f1216" />
      {/* tempered glass */}
      <mesh position={[0, 0, D / 2 - 0.002]} renderOrder={10} raycast={noRaycast}>
        <boxGeometry args={[W - 0.04, H - 0.04, 0.012]} />
        <meshStandardMaterial color="#9fb6cf" transparent opacity={0.05} roughness={0.05} metalness={0.2} envMapIntensity={0.25} depthWrite={false} />
      </mesh>
      {/* PSU shroud top + lip */}
      <Block size={[W - 0.08, 0.03, D - 0.1]} position={[0, SHROUD_TOP_Y, -0.02]} color="#1d222b" />
      <Block size={[W - 0.08, 0.07, 0.025]} position={[0, SHROUD_TOP_Y - 0.035, D / 2 - 0.08]} color="#1d222b" />
      {/* feet */}
      {[[-0.85, -0.38], [-0.85, 0.38], [0.85, -0.38], [0.85, 0.38]].map(([x, z], i) => (
        <Block key={i} size={[0.2, 0.05, 0.12]} position={[x, -H / 2 - 0.025, z]} color="#0b0c0f" radius={0.02} />
      ))}
      {/* power button + LED */}
      <mesh position={[0.8, H / 2 + 0.006, 0.3]}>
        <cylinderGeometry args={[0.035, 0.035, 0.012, 24]} />
        <meshStandardMaterial color={powerOn ? '#7dd3fc' : '#2b3038'} emissive={powerOn ? '#38bdf8' : '#000'} emissiveIntensity={powerOn ? 3 : 0} toneMapped={!powerOn} />
      </mesh>
      {/* intake + exhaust fans */}
      {frontFans.map((p, i) => <Fan key={i} position={p} rotation={[0, -Math.PI / 2, 0]} settings={settings} powerOn={powerOn} phase={i * 0.18} />)}
      <Fan position={[-0.98, 0.58, 0.0]} rotation={[0, -Math.PI / 2, 0]} settings={settings} powerOn={powerOn} phase={0.6} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Motherboard                                                         */
/* ------------------------------------------------------------------ */

export function MotherboardModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const [cx, cy] = BOARD.center;
  const local = (x: number, y: number, z = 0): Vec3 => [x - cx, y - cy, z];
  const asus = part.brand === 'ASUS';
  const pcb = asus ? '#121418' : '#1a201d';
  const sink = asus ? '#2a2d33' : '#3a3f37';
  const face = BOARD.size[2] / 2;
  const m2Count = Math.min(M2_SLOTS.length, part.specs?.m2Slots ?? 4);
  return (
    <group>
      <Block size={BOARD.size} color={pcb} metalness={0.25} roughness={0.6} />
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
/* CPU cooler (dual-tower air)                                         */
/* ------------------------------------------------------------------ */

export function CoolerModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const depth = Math.min(0.85, (part.specs?.height ?? 160) / 200);
  const finsFrom = 0.09;
  const fins = Math.round((depth - finsFrom) / 0.018);
  const noctua = part.brand === 'Noctua';
  return (
    <group>
      {/* cold plate + mounting bar */}
      <Block size={[0.15, 0.15, 0.03]} position={[0, 0, 0.045]} color="#c58a5a" metalness={0.95} roughness={0.25} />
      <Block size={[0.32, 0.04, 0.02]} position={[0, 0, 0.07]} color="#9aa0a8" metalness={0.9} />
      {/* heatpipes */}
      {[-0.17, -0.13, 0.13, 0.17].flatMap(x => [-0.06, 0.06].map(y => (
        <mesh key={`${x}${y}`} position={[x, y, finsFrom + (depth - finsFrom) / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, depth - finsFrom + 0.04, 10]} />
          <meshStandardMaterial color="#d49a6a" metalness={1} roughness={0.2} />
        </mesh>
      )))}
      {/* two fin stacks */}
      {[-0.15, 0.15].map(x => (
        <group key={x}>
          {Array.from({ length: fins }, (_, i) => (
            <Block key={i} size={[0.17, 0.5, 0.006]} position={[x, 0, finsFrom + i * 0.018]} color="#c9cfd6" metalness={0.9} roughness={0.28} />
          ))}
          <Block size={[0.175, 0.505, 0.02]} position={[x, 0, depth + 0.005]} color="#1f2228" metalness={0.6} radius={0.006} />
        </group>
      ))}
      {/* center + front fans blow front-to-rear */}
      {[0, 0.26].map(x => (
        <Fan key={x} position={[x, 0, (finsFrom + depth) / 2]} rotation={[0, -Math.PI / 2, 0]} size={0.46} rgb={!noctua}
          frameColor={noctua ? '#5a3a2e' : '#16181d'} bladeColor={noctua ? '#d8c3a5' : '#2b313b'}
          settings={settings} powerOn={powerOn} phase={x} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* RAM                                                                 */
/* ------------------------------------------------------------------ */

export function RamModel({ part, settings, powerOn, phase = 0 }: Lighting & { part: BuildComponent; phase?: number }) {
  const rgb = /RGB|Dominator/i.test(part.model);
  const spreader = part.brand === 'Corsair' ? '#1c1d21' : part.brand === 'Kingston' ? '#24262b' : '#2c3036';
  const accent = part.brand === 'Corsair' ? '#b8bec7' : part.brand === 'G.Skill' ? '#9aa1aa' : '#c0392b';
  return (
    <group>
      <Block size={[0.012, 0.56, 0.11]} position={[0, 0, 0.06]} color="#1b5c3c" />
      <Block size={[0.026, 0.55, 0.12]} position={[0, 0, 0.075]} color={spreader} metalness={0.8} roughness={0.3} radius={0.005} />
      <Block size={[0.028, 0.5, 0.012]} position={[0, 0, 0.11]} color={accent} metalness={0.9} roughness={0.2} />
      <mesh position={[0, 0, 0.152]}>
        <boxGeometry args={[0.022, 0.53, 0.025]} />
        {rgb ? <RGBMaterial settings={settings} powerOn={powerOn} phase={phase} offColor="#d6dbe2" /> : <meshStandardMaterial color="#202227" />}
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* GPU (anchored at the rear bracket, card extends toward the front)   */
/* ------------------------------------------------------------------ */

export function GPUModel({ part, settings, powerOn }: Lighting & { part: BuildComponent }) {
  const L = gpuLength(part.specs?.length);
  const nvidia = part.brand === 'NVIDIA';
  const shroud = nvidia ? '#2a2d33' : '#1e2025';
  const accent = nvidia ? '#9aa1aa' : '#c0392b';
  const fanCount = L > 1.05 ? 3 : 2;
  const fanSize = Math.min(0.42, (L / fanCount) * 0.92);
  const H = 0.48; // card height away from the board
  return (
    <group>
      {/* PCIe bracket */}
      <Block size={[0.015, 0.06, H - 0.02]} position={[0.008, -0.03, H / 2]} color="#c3c8cf" metalness={0.9} roughness={0.25} />
      {/* PCB + gold fingers */}
      <Block size={[L * 0.75, 0.012, H - 0.06]} position={[L * 0.4, -0.02, H / 2]} color="#14301f" />
      <Block size={[0.4, 0.004, 0.03]} position={[0.5, 0.01, 0.015]} color="#d4af37" metalness={1} roughness={0.25} />
      {/* backplate (visible from above) */}
      <Block size={[L, 0.012, H]} position={[L / 2, -0.004, H / 2]} color="#16181c" metalness={0.75} roughness={0.35} radius={0.004} />
      {/* shroud */}
      <Block size={[L, 0.17, H]} position={[L / 2, -0.11, H / 2]} color={shroud} metalness={0.7} roughness={0.35} radius={0.02} />
      <Block size={[L - 0.06, 0.012, 0.008]} position={[L / 2, -0.06, H + 0.001]} color={accent} metalness={0.9} roughness={0.2} />
      {/* RGB light bar on the glass-facing edge */}
      <mesh position={[L * 0.45, -0.13, H + 0.003]}>
        <boxGeometry args={[L * 0.55, 0.022, 0.006]} />
        <RGBMaterial settings={settings} powerOn={powerOn} phase={0.5} />
      </mesh>
      {/* 16-pin power connector */}
      <Block size={[0.07, 0.03, 0.025]} position={[L * 0.68, -0.025, H + 0.012]} color="#111" />
      {/* fans face down */}
      {Array.from({ length: fanCount }, (_, i) => (
        <Fan key={i} position={[(L / fanCount) * (i + 0.5), -0.2, H / 2]} rotation={[Math.PI / 2, 0, 0]} size={fanSize} rgb={false} settings={settings} powerOn={powerOn} blades={9} bladeColor="#20242b" frameColor={shroud} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* PSU                                                                 */
/* ------------------------------------------------------------------ */

export function PSUModel({ part }: { part: BuildComponent }) {
  const [w, h, d] = PSU.size;
  const watts = part.specs?.wattage ?? 850;
  return (
    <group>
      <Block size={[w, h, d]} color="#1a1c20" metalness={0.6} roughness={0.4} radius={0.015} />
      {/* side label facing the glass */}
      <Block size={[w * 0.7, h * 0.55, 0.004]} position={[0, 0.01, d / 2 + 0.002]} color="#2a2e36" />
      <Block size={[w * 0.5, 0.025, 0.004]} position={[0, 0.07, d / 2 + 0.005]} color={watts >= 1200 ? '#e5e7eb' : '#9ca3af'} />
      <Block size={[w * 0.3, 0.015, 0.004]} position={[0, 0.02, d / 2 + 0.005]} color="#64748b" />
      {/* modular sockets on the front face */}
      {[0, 1, 2, 3, 4, 5].map(i => <Block key={i} size={[0.004, 0.05, 0.07]} position={[w / 2 + 0.002, -0.06 + (i % 2) * 0.08, -0.2 + Math.floor(i / 2) * 0.12]} color="#0c0c0c" />)}
      {/* bottom intake grille */}
      <mesh position={[0, -h / 2 - 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.04, 0.24, 32]} />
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
  return (
    <group>
      <Block size={[0.3, 0.075, 0.006]} color="#0f172a" />
      <Block size={[0.26, 0.068, 0.012]} position={[0.01, 0, 0.008]} color="#16191f" metalness={0.8} roughness={0.35} />
      <Block size={[0.12, 0.03, 0.002]} position={[0.03, 0, 0.015]} color={label} />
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
