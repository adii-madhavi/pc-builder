import type { Build, BuildComponent } from '@/lib/store';
import { isNvme } from '@/lib/build-utils';
import { DRIVE_BAYS, M2_SLOTS, RAM_SLOT_X } from './layout';

export type PartType = keyof Build['components'];

export interface AssemblyStep {
  type: PartType | 'finish';
  title: string;
  instructions: string;
}

/** Real-world install order used by the guided assembly mode. */
export const ASSEMBLY_STEPS: AssemblyStep[] = [
  { type: 'case', title: 'Prepare the case', instructions: 'Remove the tempered-glass side panel and lay the case on its side. Check that the motherboard standoffs match your ATX board.' },
  { type: 'psu', title: 'Mount the power supply', instructions: 'Slide the PSU into the basement with its fan facing down toward the dust filter, then secure it with four screws from the rear.' },
  { type: 'motherboard', title: 'Install the motherboard', instructions: 'Line the rear I/O up with the case opening, rest the board on the standoffs and screw it down — snug, not tight.' },
  { type: 'cpu', title: 'Seat the CPU', instructions: 'Lift the socket lever, align the triangle on the CPU with the socket marker and drop it in without pressing. Close the lever.' },
  { type: 'cooler', title: 'Mount the CPU cooler', instructions: 'Apply a pea-sized dot of thermal paste, place the cooler and tighten the screws in an X pattern. Plug the fan into CPU_FAN.' },
  { type: 'ram', title: 'Install the memory', instructions: 'Open the DIMM latches and press each stick in until it clicks. With two sticks, use slots A2 and B2 (2nd and 4th from the CPU).' },
  { type: 'storage', title: 'Add the drives', instructions: 'NVMe drives go into the M.2 slots at a slight angle, then screw down. SATA drives slide into the drive bays and need a SATA data and power cable.' },
  { type: 'gpu', title: 'Install the graphics card', instructions: 'Remove the rear slot covers, push the card into the top PCIe x16 slot until it clicks and screw the bracket in.' },
  { type: 'finish', title: 'Cables & first boot', instructions: 'Connect the 24-pin, CPU EPS and GPU power cables, plus the front-panel headers. Close the case and press the power button.' },
];

export interface PlacedPart {
  /** Stable key used for selection, e.g. `ram-1` or `storage-0`. */
  id: string;
  type: PartType;
  part: BuildComponent;
  /** Index among parts of the same kind (RAM slot, M.2 slot, drive bay). */
  slot: number;
  /** For storage: whether it is mounted in an M.2 slot or a drive bay. */
  mount?: 'm2' | 'bay';
  /** False when there is no physical slot left; the part is listed but not drawn. */
  fits: boolean;
}

/** RAM fill order: A2, B2 first (best for dual-channel), then A1, B1. */
const RAM_ORDER = [1, 3, 0, 2];

export function placeParts(components: Build['components']): PlacedPart[] {
  const placed: PlacedPart[] = [];
  const single: PartType[] = ['case', 'psu', 'motherboard', 'cpu', 'cooler', 'gpu'];
  for (const type of single) {
    const part = components[type] as BuildComponent | undefined;
    if (part) placed.push({ id: type, type, part, slot: 0, fits: true });
  }
  const ramSlots = Math.min(RAM_SLOT_X.length, components.motherboard?.specs?.ramSlots ?? 4);
  (components.ram ?? []).forEach((part, i) => {
    placed.push({ id: `ram-${i}`, type: 'ram', part, slot: RAM_ORDER[i] ?? i, fits: i < ramSlots });
  });
  const m2Slots = Math.min(M2_SLOTS.length, components.motherboard?.specs?.m2Slots ?? 4);
  let m2 = 0;
  let bay = 0;
  (components.storage ?? []).forEach((part, i) => {
    if (isNvme(part)) {
      placed.push({ id: `storage-${i}`, type: 'storage', part, slot: m2, mount: 'm2', fits: m2 < m2Slots });
      m2++;
    } else {
      placed.push({ id: `storage-${i}`, type: 'storage', part, slot: bay, mount: 'bay', fits: bay < DRIVE_BAYS.length });
      bay++;
    }
  });
  return placed;
}

export const stepIndexOf = (type: PartType) => ASSEMBLY_STEPS.findIndex(step => step.type === type);

export function describeSpecs(part: BuildComponent): string[] {
  const s = part.specs ?? {};
  const lines: string[] = [];
  switch (part.type.toLowerCase()) {
    case 'cpu': lines.push(`${s.cores} cores / ${s.threads} threads${s.boost ? ` · ${s.boost} GHz boost` : ''}`, `Socket ${s.socket}`, part.tdp ? `${part.tdp} W max power` : ''); break;
    case 'gpu': lines.push(`${s.vram} GB ${s.memory}${s.slots ? ` · ${s.slots}-slot` : ''}`, s.length ? `${s.length} mm long` : '', part.power ? `${part.power} W board power` : ''); break;
    case 'motherboard': lines.push(`${s.socket} · ${s.formFactor} · ${s.ramType}`, `${s.ramSlots ?? 4} DIMM · ${s.m2Slots ?? '?'} M.2 · ${s.sataPorts ?? '?'} SATA`); break;
    case 'ram': lines.push(`${s.capacity} GB ${s.type}-${s.speed}`); break;
    case 'storage': lines.push(`${s.capacity} TB ${s.type}`, `${s.interface}${s.gen ? ` PCIe ${s.gen}.0` : ''} interface`); break;
    case 'psu': lines.push(`${s.wattage} W · ${s.size ?? 'ATX'}`, `${s.efficiency} · ${s.modular ?? ''} modular`); break;
    case 'cooler': lines.push(s.kind === 'aio' ? `${s.radiator} mm liquid AIO` : `${s.towers ?? 2}-tower air · ${s.height} mm tall`, `Fits ${(s.sockets ?? []).join(', ')}`); break;
    case 'case': lines.push(`${s.formFactor} · ${s.style ?? ''} · ${s.color ?? ''}`, `GPU up to ${s.maxGpuLength} mm · rad up to ${s.maxRadiator ?? 360} mm`, `Air cooler up to ${s.maxCoolerHeight} mm`); break;
  }
  return lines.filter(Boolean);
}
