import type { Build, BuildComponent } from './store';

export const componentTypes = ['cpu', 'motherboard', 'ram', 'gpu', 'storage', 'psu', 'cooler', 'case'] as const;

/** Parts that can be added more than once, and how many the UI allows. */
export const multiSelectLimits: Partial<Record<(typeof componentTypes)[number], number>> = { ram: 4, storage: 6 };

export const isNvme = (part: BuildComponent) => part.specs?.interface === 'NVMe';

const partWatts = (part: BuildComponent, type: string) => {
  if (type === 'ram') return 5;
  if (type === 'storage') return part.specs?.type === 'HDD' ? 9 : isNvme(part) ? 7 : 4;
  return 0;
};

export function summarizeBuild(components: Build['components']) {
  const parts = Object.values(components).flat().filter(Boolean) as BuildComponent[];
  const totalCost = parts.reduce((sum, part) => sum + part.price, 0);
  const msrpCost = parts.reduce((sum, part) => sum + (part.msrp ?? part.price), 0);
  const errors: string[] = [];
  const warnings = componentTypes.filter(type => !components[type] || (Array.isArray(components[type]) && !components[type].length)).map(type => `Select a ${type} component.`);
  const { cpu, motherboard, ram = [], storage = [], psu, gpu, cooler, case: chassis } = components;

  if (cpu && motherboard && cpu.specs?.socket !== motherboard.specs?.socket) errors.push('CPU and motherboard sockets do not match.');
  if (motherboard && ram.some(part => part.specs?.type !== motherboard.specs?.ramType)) errors.push('RAM type does not match the motherboard.');
  if (cpu && cooler && !cooler.specs?.sockets?.includes(cpu.specs?.socket)) errors.push('Cooler does not support the CPU socket.');
  if (cooler && chassis && cooler.specs?.kind !== 'aio' && cooler.specs?.height > chassis.specs?.maxCoolerHeight) errors.push('Cooler is too tall for the case.');
  if (cooler && chassis && cooler.specs?.kind === 'aio' && cooler.specs.radiator > (chassis.specs?.maxRadiator ?? 360)) errors.push(`The case fits radiators up to ${chassis.specs?.maxRadiator} mm.`);
  if (motherboard && chassis?.specs?.supports && !chassis.specs.supports.includes(motherboard.specs?.formFactor)) errors.push(`The case does not fit a ${motherboard.specs?.formFactor} motherboard.`);
  if (psu && chassis && psu.specs?.size === 'SFX') warnings.push('SFX power supplies need an SFX-to-ATX bracket in an ATX case.');
  if (gpu && chassis && gpu.specs?.length > chassis.specs?.maxGpuLength) errors.push('GPU is too long for the case.');

  // Multi-part checks: slot counts and channel balance.
  const ramSlots = motherboard?.specs?.ramSlots ?? 4;
  if (ram.length > ramSlots) errors.push(`The motherboard has ${ramSlots} RAM slots but ${ram.length} sticks are selected.`);
  if (ram.length === 1 || ram.length === 3) warnings.push('Use 2 or 4 RAM sticks to run in dual-channel mode.');
  if (new Set(ram.map(part => part._id)).size > 1) warnings.push('Mixing different RAM kits can force lower speeds; matching sticks are recommended.');
  const nvme = storage.filter(isNvme);
  const sata = storage.filter(part => !isNvme(part));
  const m2Slots = motherboard?.specs?.m2Slots ?? 4;
  if (nvme.length > m2Slots) errors.push(`The motherboard has ${m2Slots} M.2 slots but ${nvme.length} NVMe drives are selected.`);
  const sataPorts = motherboard?.specs?.sataPorts ?? 4;
  if (sata.length > sataPorts) errors.push(`The motherboard has ${sataPorts} SATA ports but ${sata.length} SATA drives are selected.`);
  const driveBays = chassis?.specs?.driveBays ?? 4;
  if (sata.length > driveBays) errors.push(`The case has ${driveBays} drive bays but ${sata.length} SATA drives are selected.`);

  const extraWatts = ram.reduce((sum, part) => sum + partWatts(part, 'ram'), 0) + storage.reduce((sum, part) => sum + partWatts(part, 'storage'), 0);
  const estimatedWatts = parts.length ? (cpu?.tdp || 0) + (gpu?.power || 0) + 50 + extraWatts : 0;
  const recommendedWatts = Math.ceil(estimatedWatts * 1.25);
  if (psu && psu.specs?.wattage < recommendedWatts) errors.push(`Power supply is too small; allow at least ${recommendedWatts}W.`);
  return { totalCost, msrpCost, estimatedWatts, recommendedWatts, compatibility: { isCompatible: errors.length === 0, errors, warnings } };
}
