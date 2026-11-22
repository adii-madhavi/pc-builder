import type { BuildComponent } from './store';

/**
 * Parts catalog with US street prices (snapshot: Nov 2026) and monthly price history.
 *
 * `msrp`   = launch list price (or typical pre-shortage price for RAM/SSD).
 * `price`  = current street price, from the trackers in PRICE_SOURCES.
 * `priceHistory` = monthly estimate: category trend curve (anchored to the cited
 * data points) scaled so it starts near MSRP and ends exactly at `price`.
 * ponytail: static snapshot; swap in a live price feed when one is available.
 */
export const PRICE_SNAPSHOT = '2026-11';

export const PRICE_SOURCES = [
  { label: "Tom's Hardware CPU/GPU/SSD price indexes", url: 'https://www.tomshardware.com/news/lowest-cpu-prices' },
  { label: 'ComputingForGeeks GPU prices (Nov 2026)', url: 'https://computingforgeeks.com/gpu-prices/' },
  { label: 'videocardprices.com GPU Price Index', url: 'https://videocardprices.com/gpu-price-index/' },
  { label: 'Tech Insider DDR5 price tracking 2026', url: 'https://tech-insider.org/ddr5-ram-prices-2026/' },
  { label: 'Tom\'s Hardware: SSD pricing one year into the AI crisis', url: 'https://www.tomshardware.com/pc-components/ssds/state-of-play-ssd-pricing-one-year-into-the-ai-component-crisis-220-percent-price-increases-are-crippling-the-diy-market' },
  { label: 'GameGavel AMD Ryzen Black Friday 2026 prices', url: 'https://gamegavel.com/amd-ryzen-black-friday-2026-deals-9800x3d-9850x3d-9900x3d-9950x3d-price/' },
];

export interface PricePoint { date: string; price: number }

/** Price multiplier vs MSRP at known dates (linear in between). */
const TREND: Record<string, [string, number][]> = {
  cpu: [['2025-01', 1], ['2025-06', 0.93], ['2026-01', 0.9], ['2026-11', 0.88]],
  gpu: [['2025-01', 1], ['2025-06', 1.06], ['2025-10', 1.0], ['2026-01', 1.15], ['2026-04', 1.35], ['2026-08', 1.5], ['2026-11', 1.55]],
  ram: [['2025-01', 1], ['2025-06', 0.88], ['2025-10', 1.7], ['2025-12', 3.6], ['2026-03', 4.4], ['2026-05', 3.9], ['2026-08', 4.9], ['2026-11', 4.3]],
  storage: [['2025-01', 1], ['2025-06', 0.9], ['2025-10', 1.1], ['2026-01', 1.6], ['2026-05', 2.2], ['2026-09', 2.6], ['2026-11', 2.9]],
  other: [['2025-01', 1], ['2025-06', 1], ['2026-04', 1.06], ['2026-11', 1.1]],
};

const monthIndex = (ym: string) => { const [y, m] = ym.split('-').map(Number); return y * 12 + m - 1; };
const monthLabel = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

function trendAt(curve: [string, number][], i: number) {
  for (let k = 1; k < curve.length; k++) {
    const a = monthIndex(curve[k - 1][0]), b = monthIndex(curve[k][0]);
    if (i <= b) return curve[k - 1][1] + (curve[k][1] - curve[k - 1][1]) * Math.max(0, (i - a) / (b - a));
  }
  return curve[curve.length - 1][1];
}

export function buildPriceHistory(category: string, msrp: number, price: number, launch: string): PricePoint[] {
  const curve = TREND[category] ?? TREND.other;
  const end = monthIndex(PRICE_SNAPSHOT);
  const start = Math.max(monthIndex('2025-01'), monthIndex(launch));
  const t0 = trendAt(curve, start), span = trendAt(curve, end) - t0;
  const points: PricePoint[] = [];
  for (let i = start; i <= end; i++) {
    // Rescale the curve so the series runs MSRP -> today's price; overshoots (RAM peak) are kept.
    const t = i === end ? 1 : Math.abs(span) < 1e-6 ? (i - start) / Math.max(1, end - start) : (trendAt(curve, i) - t0) / span;
    points.push({ date: monthLabel(i), price: Math.round(Math.max(msrp * 0.5, msrp + (price - msrp) * t)) });
  }
  return points;
}

type Row = [id: string, brand: string, model: string, msrp: number, price: number, launch: string, specs: Record<string, any>, extra?: Partial<BuildComponent>];

const make = (category: string, type: string) => (rows: Row[]): BuildComponent[] =>
  rows.map(([_id, brand, model, msrp, price, launch, specs, extra]) => ({
    _id, type, brand, model, price, msrp, launch, specs, ...extra,
    priceHistory: buildPriceHistory(category, msrp, price, launch),
  }));

const ALL_SOCKETS = ['AM5', 'AM4', 'LGA1700', 'LGA1851'];

export const catalog: Record<string, BuildComponent[]> = {
  cpu: make('cpu', 'CPU')([
    ['cpu_9950x3d', 'AMD', 'Ryzen 9 9950X3D', 699, 624, '2025-03', { cores: 16, threads: 32, socket: 'AM5', boost: 5.7 }, { tdp: 170, performanceScore: 98 }],
    ['cpu_9850x3d', 'AMD', 'Ryzen 7 9850X3D', 499, 479, '2026-01', { cores: 8, threads: 16, socket: 'AM5', boost: 5.6 }, { tdp: 120, performanceScore: 97 }],
    ['cpu_9800x3d', 'AMD', 'Ryzen 7 9800X3D', 479, 429, '2024-11', { cores: 8, threads: 16, socket: 'AM5', boost: 5.2 }, { tdp: 120, performanceScore: 96 }],
    ['cpu_9950x', 'AMD', 'Ryzen 9 9950X', 649, 529, '2024-08', { cores: 16, threads: 32, socket: 'AM5', boost: 5.7 }, { tdp: 170, performanceScore: 93 }],
    ['cpu_9900x', 'AMD', 'Ryzen 9 9900X', 499, 379, '2024-08', { cores: 12, threads: 24, socket: 'AM5', boost: 5.6 }, { tdp: 120, performanceScore: 89 }],
    ['cpu_9700x', 'AMD', 'Ryzen 7 9700X', 359, 299, '2024-08', { cores: 8, threads: 16, socket: 'AM5', boost: 5.5 }, { tdp: 105, performanceScore: 84 }],
    ['cpu_9600x', 'AMD', 'Ryzen 5 9600X', 279, 199, '2024-08', { cores: 6, threads: 12, socket: 'AM5', boost: 5.4 }, { tdp: 105, performanceScore: 78 }],
    ['cpu_7600x', 'AMD', 'Ryzen 5 7600X', 299, 179, '2022-09', { cores: 6, threads: 12, socket: 'AM5', boost: 5.3 }, { tdp: 105, performanceScore: 72 }],
    ['cpu_285k', 'Intel', 'Core Ultra 9 285K', 589, 499, '2024-10', { cores: 24, threads: 24, socket: 'LGA1851', boost: 5.7 }, { tdp: 250, performanceScore: 94 }],
    ['cpu_265k', 'Intel', 'Core Ultra 7 265K', 394, 299, '2024-10', { cores: 20, threads: 20, socket: 'LGA1851', boost: 5.5 }, { tdp: 250, performanceScore: 89 }],
    ['cpu_245k', 'Intel', 'Core Ultra 5 245K', 309, 229, '2024-10', { cores: 14, threads: 14, socket: 'LGA1851', boost: 5.2 }, { tdp: 159, performanceScore: 81 }],
    ['cpu_1', 'Intel', 'Core i9-14900K', 589, 429, '2023-10', { cores: 24, threads: 32, socket: 'LGA1700', boost: 6.0 }, { tdp: 253, performanceScore: 92 }],
    ['cpu_3', 'Intel', 'Core i7-14700K', 409, 319, '2023-10', { cores: 20, threads: 28, socket: 'LGA1700', boost: 5.6 }, { tdp: 253, performanceScore: 88 }],
    ['cpu_14600k', 'Intel', 'Core i5-14600K', 319, 229, '2023-10', { cores: 14, threads: 20, socket: 'LGA1700', boost: 5.3 }, { tdp: 181, performanceScore: 80 }],
    ['cpu_12400f', 'Intel', 'Core i5-12400F', 167, 109, '2022-01', { cores: 6, threads: 12, socket: 'LGA1700', boost: 4.4 }, { tdp: 117, performanceScore: 62 }],
  ]),

  gpu: make('gpu', 'GPU')([
    ['gpu_5090', 'NVIDIA', 'GeForce RTX 5090 Founders Edition', 1999, 6199, '2025-01', { vram: 32, memory: 'GDDR7', length: 304, slots: 2 }, { power: 575, performanceScore: 100 }],
    ['gpu_5080', 'NVIDIA', 'GeForce RTX 5080 Founders Edition', 999, 1850, '2025-01', { vram: 16, memory: 'GDDR7', length: 304, slots: 2 }, { power: 360, performanceScore: 86 }],
    ['gpu_5070ti', 'ASUS', 'TUF RTX 5070 Ti OC', 749, 1099, '2025-02', { vram: 16, memory: 'GDDR7', length: 329, slots: 3, color: 'black' }, { power: 300, performanceScore: 79 }],
    ['gpu_5070ti_w', 'MSI', 'RTX 5070 Ti Gaming Trio White', 799, 1149, '2025-02', { vram: 16, memory: 'GDDR7', length: 338, slots: 3, color: 'white' }, { power: 300, performanceScore: 79 }],
    ['gpu_5070', 'NVIDIA', 'GeForce RTX 5070 Founders Edition', 549, 749, '2025-03', { vram: 12, memory: 'GDDR7', length: 242, slots: 2 }, { power: 250, performanceScore: 70 }],
    ['gpu_5060ti', 'Gigabyte', 'RTX 5060 Ti 16GB Windforce', 429, 549, '2025-04', { vram: 16, memory: 'GDDR7', length: 261, slots: 2 }, { power: 180, performanceScore: 58 }],
    ['gpu_5060', 'MSI', 'RTX 5060 Ventus 2X', 299, 349, '2025-05', { vram: 8, memory: 'GDDR7', length: 197, slots: 2 }, { power: 145, performanceScore: 50 }],
    ['gpu_1', 'NVIDIA', 'GeForce RTX 4090 Founders Edition', 1599, 2899, '2022-10', { vram: 24, memory: 'GDDR6X', length: 304, slots: 3 }, { power: 450, performanceScore: 91 }],
    ['gpu_9070xt', 'Sapphire', 'Pulse RX 9070 XT', 599, 930, '2025-03', { vram: 16, memory: 'GDDR6', length: 280, slots: 3 }, { power: 304, performanceScore: 77 }],
    ['gpu_9070xt_w', 'ASRock', 'RX 9070 XT Steel Legend White', 629, 959, '2025-03', { vram: 16, memory: 'GDDR6', length: 295, slots: 3, color: 'white' }, { power: 304, performanceScore: 77 }],
    ['gpu_9070', 'PowerColor', 'Hellhound RX 9070', 549, 789, '2025-03', { vram: 16, memory: 'GDDR6', length: 300, slots: 2 }, { power: 220, performanceScore: 72 }],
    ['gpu_9060xt', 'XFX', 'Swift RX 9060 XT 16GB', 349, 449, '2025-06', { vram: 16, memory: 'GDDR6', length: 240, slots: 2 }, { power: 160, performanceScore: 56 }],
    ['gpu_2', 'AMD', 'Radeon RX 7900 XTX', 999, 899, '2022-12', { vram: 24, memory: 'GDDR6', length: 287, slots: 2 }, { power: 355, performanceScore: 80 }],
    ['gpu_b580', 'Intel', 'Arc B580 Limited Edition', 249, 299, '2024-12', { vram: 12, memory: 'GDDR6', length: 272, slots: 2 }, { power: 190, performanceScore: 46 }],
  ]),

  motherboard: make('other', 'Motherboard')([
    ['mobo_x870e_e', 'ASUS', 'ROG Strix X870E-E Gaming WiFi', 499, 549, '2024-09', { socket: 'AM5', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 4, sataPorts: 4, color: 'black' }],
    ['mobo_x870_tomahawk', 'MSI', 'MAG X870 Tomahawk WiFi', 299, 329, '2024-09', { socket: 'AM5', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 4, sataPorts: 4, color: 'gray' }],
    ['mobo_b850_aorus', 'Gigabyte', 'B850 Aorus Elite WiFi7 Ice', 249, 269, '2025-01', { socket: 'AM5', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 3, sataPorts: 4, color: 'white' }],
    ['mobo_2', 'MSI', 'MAG B650 Tomahawk WiFi', 219, 199, '2022-10', { socket: 'AM5', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 2, sataPorts: 4, color: 'gray' }],
    ['mobo_b650m', 'ASRock', 'B650M Pro RS WiFi', 159, 159, '2023-04', { socket: 'AM5', formFactor: 'mATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 3, sataPorts: 4, color: 'black' }],
    ['mobo_z890_hero', 'ASUS', 'ROG Maximus Z890 Hero', 699, 729, '2024-10', { socket: 'LGA1851', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 4, sataPorts: 4, color: 'black' }],
    ['mobo_z890_carbon', 'MSI', 'MPG Z890 Carbon WiFi', 499, 519, '2024-10', { socket: 'LGA1851', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 4, sataPorts: 4, color: 'black' }],
    ['mobo_z890_aorus', 'Gigabyte', 'Z890 Aorus Elite WiFi7', 319, 339, '2024-10', { socket: 'LGA1851', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 4, sataPorts: 4, color: 'gray' }],
    ['mobo_b860_tuf', 'ASUS', 'TUF Gaming B860-Plus WiFi', 199, 219, '2025-01', { socket: 'LGA1851', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 3, sataPorts: 4, color: 'tan' }],
    ['mobo_1', 'ASUS', 'ROG Strix Z790-E Gaming WiFi', 449, 399, '2022-10', { socket: 'LGA1700', formFactor: 'ATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 4, sataPorts: 4, color: 'black' }],
    ['mobo_b760m', 'MSI', 'PRO B760M-A WiFi', 149, 149, '2023-01', { socket: 'LGA1700', formFactor: 'mATX', ramType: 'DDR5', ramSlots: 4, m2Slots: 2, sataPorts: 4, color: 'gray' }],
    ['mobo_b760_ddr4', 'Gigabyte', 'B760 DS3H DDR4', 129, 129, '2023-01', { socket: 'LGA1700', formFactor: 'ATX', ramType: 'DDR4', ramSlots: 4, m2Slots: 2, sataPorts: 4, color: 'black' }],
  ]),

  // Priced per module (one stick = one DIMM slot).
  ram: make('ram', 'RAM')([
    ['ram_1', 'G.Skill', 'Trident Z5 RGB DDR5-6000 CL30 16GB', 60, 235, '2023-01', { capacity: 16, speed: 6000, type: 'DDR5', style: 'rgb', color: 'black' }, { performanceScore: 86 }],
    ['ram_royal', 'G.Skill', 'Trident Z5 Royal Neo DDR5-6000 16GB', 85, 289, '2024-03', { capacity: 16, speed: 6000, type: 'DDR5', style: 'royal', color: 'silver' }, { performanceScore: 86 }],
    ['ram_flare', 'G.Skill', 'Flare X5 DDR5-6000 CL30 16GB', 50, 215, '2023-01', { capacity: 16, speed: 6000, type: 'DDR5', style: 'lowprofile', color: 'black' }, { performanceScore: 85 }],
    ['ram_2', 'Corsair', 'Dominator Titanium RGB DDR5-6400 16GB', 90, 299, '2023-10', { capacity: 16, speed: 6400, type: 'DDR5', style: 'dominator', color: 'white' }, { performanceScore: 88 }],
    ['ram_veng_rgb', 'Corsair', 'Vengeance RGB DDR5-6000 16GB', 55, 225, '2023-01', { capacity: 16, speed: 6000, type: 'DDR5', style: 'rgb', color: 'black' }, { performanceScore: 85 }],
    ['ram_veng_32', 'Corsair', 'Vengeance DDR5-5600 32GB', 95, 419, '2023-06', { capacity: 32, speed: 5600, type: 'DDR5', style: 'heatspreader', color: 'black' }, { performanceScore: 82 }],
    ['ram_3', 'Kingston', 'Fury Beast RGB DDR5-6000 16GB', 50, 215, '2023-01', { capacity: 16, speed: 6000, type: 'DDR5', style: 'rgb', color: 'black' }, { performanceScore: 84 }],
    ['ram_renegade', 'Kingston', 'Fury Renegade RGB DDR5-6400 32GB', 120, 459, '2024-01', { capacity: 32, speed: 6400, type: 'DDR5', style: 'rgb', color: 'silver' }, { performanceScore: 89 }],
    ['ram_delta', 'TeamGroup', 'T-Force Delta RGB DDR5-6000 16GB', 48, 209, '2023-01', { capacity: 16, speed: 6000, type: 'DDR5', style: 'rgb', color: 'white' }, { performanceScore: 84 }],
    ['ram_crucial', 'Crucial', 'Pro DDR5-5600 16GB', 42, 189, '2023-06', { capacity: 16, speed: 5600, type: 'DDR5', style: 'heatspreader', color: 'gray' }, { performanceScore: 80 }],
    ['ram_lexar', 'Lexar', 'Ares RGB DDR5-6000 16GB White', 48, 205, '2024-01', { capacity: 16, speed: 6000, type: 'DDR5', style: 'rgb', color: 'white' }, { performanceScore: 84 }],
    ['ram_lpx', 'Corsair', 'Vengeance LPX DDR4-3200 16GB', 30, 109, '2016-01', { capacity: 16, speed: 3200, type: 'DDR4', style: 'lowprofile', color: 'black' }, { performanceScore: 65 }],
  ]),

  storage: make('storage', 'Storage')([
    ['ssd_9100', 'Samsung', '9100 Pro 2TB (PCIe 5.0)', 299, 449, '2025-03', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 5 }, { performanceScore: 99 }],
    ['ssd_1', 'Samsung', '990 Pro 2TB', 179, 389, '2022-10', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 4 }, { performanceScore: 94 }],
    ['ssd_990evo4', 'Samsung', '990 Evo Plus 4TB', 279, 599, '2024-10', { capacity: 4, interface: 'NVMe', type: 'SSD', gen: 4 }, { performanceScore: 88 }],
    ['ssd_sn8100', 'WD Black', 'SN8100 2TB (PCIe 5.0)', 279, 449, '2025-05', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 5 }, { performanceScore: 98 }],
    ['ssd_2', 'WD Black', 'SN850X 2TB', 149, 349, '2022-08', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 4 }, { performanceScore: 92 }],
    ['ssd_t705', 'Crucial', 'T705 2TB (PCIe 5.0)', 259, 429, '2024-03', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 5 }, { performanceScore: 97 }],
    ['ssd_p3plus', 'Crucial', 'P3 Plus 2TB', 109, 249, '2022-06', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 4 }, { performanceScore: 78 }],
    ['ssd_3', 'SK Hynix', 'Platinum P41 2TB', 149, 329, '2022-05', { capacity: 2, interface: 'NVMe', type: 'SSD', gen: 4 }, { performanceScore: 90 }],
    ['ssd_nv3', 'Kingston', 'NV3 1TB', 59, 139, '2024-09', { capacity: 1, interface: 'NVMe', type: 'SSD', gen: 4 }, { performanceScore: 72 }],
    ['ssd_4', 'Samsung', '870 EVO 1TB (SATA)', 89, 179, '2021-01', { capacity: 1, interface: 'SATA', type: 'SSD' }, { performanceScore: 70 }],
    ['ssd_mx500', 'Crucial', 'MX500 2TB (SATA)', 119, 239, '2018-01', { capacity: 2, interface: 'SATA', type: 'SSD' }, { performanceScore: 68 }],
    ['hdd_1', 'Seagate', 'IronWolf 4TB HDD', 99, 129, '2020-01', { capacity: 4, interface: 'SATA', type: 'HDD' }, { performanceScore: 45 }],
    ['hdd_redplus', 'WD', 'Red Plus 8TB HDD', 189, 249, '2021-01', { capacity: 8, interface: 'SATA', type: 'HDD' }, { performanceScore: 46 }],
    ['hdd_barracuda', 'Seagate', 'BarraCuda 2TB HDD', 59, 89, '2019-01', { capacity: 2, interface: 'SATA', type: 'HDD' }, { performanceScore: 40 }],
  ]),

  psu: make('other', 'PSU')([
    ['psu_1', 'Corsair', 'HX1500i', 399, 429, '2022-06', { wattage: 1500, efficiency: '80+ Platinum', modular: 'Full', size: 'ATX', color: 'black', style: 'premium' }],
    ['psu_thor', 'ASUS', 'ROG Thor 1200P2 (OLED)', 359, 379, '2022-10', { wattage: 1200, efficiency: '80+ Platinum', modular: 'Full', size: 'ATX', color: 'black', style: 'oled' }],
    ['psu_edge', 'Lian Li', 'Edge 1300 White', 299, 319, '2024-06', { wattage: 1300, efficiency: '80+ Platinum', modular: 'Full', size: 'ATX', color: 'white', style: 'premium' }],
    ['psu_dp13', 'be quiet!', 'Dark Power 13 1000W', 299, 309, '2023-03', { wattage: 1000, efficiency: '80+ Titanium', modular: 'Full', size: 'ATX', color: 'black', style: 'premium' }],
    ['psu_tt1200', 'Thermaltake', 'Toughpower GF A3 1200W', 199, 219, '2023-01', { wattage: 1200, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_shift', 'Corsair', 'RM1000x Shift', 199, 219, '2023-03', { wattage: 1000, efficiency: '80+ Gold', modular: 'Full (side)', size: 'ATX', color: 'black', style: 'shift' }],
    ['psu_vertex', 'Seasonic', 'Vertex GX-1000', 229, 239, '2023-01', { wattage: 1000, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_a1000g', 'MSI', 'MPG A1000G PCIE5', 179, 189, '2023-01', { wattage: 1000, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_c1200', 'NZXT', 'C1200 Gold ATX 3.1 White', 219, 229, '2024-08', { wattage: 1200, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'white', style: 'standard' }],
    ['psu_rm850e', 'Corsair', 'RM850e', 109, 119, '2023-03', { wattage: 850, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_pp12', 'be quiet!', 'Pure Power 12 M 850W', 119, 129, '2023-01', { wattage: 850, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_mwe850', 'Cooler Master', 'MWE Gold 850 V2', 99, 109, '2021-01', { wattage: 850, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_focus750', 'Seasonic', 'Focus GX-750', 129, 129, '2021-01', { wattage: 750, efficiency: '80+ Gold', modular: 'Full', size: 'ATX', color: 'black', style: 'standard' }],
    ['psu_sf750', 'Corsair', 'SF750 (SFX)', 189, 199, '2018-06', { wattage: 750, efficiency: '80+ Platinum', modular: 'Full', size: 'SFX', color: 'black', style: 'standard' }],
  ]),

  cooler: make('other', 'Cooler')([
    ['cooler_d15g2', 'Noctua', 'NH-D15 G2', 149, 149, '2024-06', { kind: 'air', towers: 2, height: 168, sockets: ALL_SOCKETS, color: 'brown' }],
    ['cooler_1', 'Noctua', 'NH-D15', 119, 109, '2014-01', { kind: 'air', towers: 2, height: 165, sockets: ALL_SOCKETS, color: 'brown' }],
    ['cooler_u12a', 'Noctua', 'NH-U12A chromax.black', 149, 149, '2021-01', { kind: 'air', towers: 1, height: 158, sockets: ALL_SOCKETS, color: 'black' }],
    ['cooler_pa120', 'Thermalright', 'Peerless Assassin 120 SE', 35, 39, '2022-06', { kind: 'air', towers: 2, height: 155, sockets: ALL_SOCKETS, color: 'silver' }],
    ['cooler_ak620d', 'DeepCool', 'AK620 Digital', 79, 85, '2023-03', { kind: 'air', towers: 2, height: 162, sockets: ALL_SOCKETS, color: 'black', display: true }],
    ['cooler_drp5', 'be quiet!', 'Dark Rock Pro 5', 99, 109, '2023-06', { kind: 'air', towers: 2, height: 168, sockets: ALL_SOCKETS, color: 'black' }],
    ['cooler_af36', 'Arctic', 'Freezer 36', 37, 37, '2024-01', { kind: 'air', towers: 1, height: 159, sockets: ALL_SOCKETS, color: 'black' }],
    ['cooler_lf3', 'Arctic', 'Liquid Freezer III Pro 360', 119, 129, '2024-09', { kind: 'aio', radiator: 360, height: 0, sockets: ALL_SOCKETS, color: 'black' }],
    ['cooler_titan', 'Corsair', 'iCUE Link Titan 360 RX RGB', 239, 259, '2024-08', { kind: 'aio', radiator: 360, height: 0, sockets: ALL_SOCKETS, color: 'black', rgb: true }],
    ['cooler_kraken', 'NZXT', 'Kraken Elite 360 RGB (LCD)', 279, 289, '2024-03', { kind: 'aio', radiator: 360, height: 0, sockets: ALL_SOCKETS, color: 'white', rgb: true, display: true }],
    ['cooler_galahad', 'Lian Li', 'Galahad II Trinity 360 White', 149, 159, '2023-06', { kind: 'aio', radiator: 360, height: 0, sockets: ALL_SOCKETS, color: 'white', rgb: true }],
    ['cooler_lt720', 'DeepCool', 'LT720 360', 129, 129, '2023-01', { kind: 'aio', radiator: 360, height: 0, sockets: ALL_SOCKETS, color: 'black', rgb: true }],
    ['cooler_nautilus', 'Corsair', 'Nautilus 240 RS', 89, 89, '2024-10', { kind: 'aio', radiator: 240, height: 0, sockets: ALL_SOCKETS, color: 'black' }],
  ]),

  case: make('other', 'Case')([
    ['case_1', 'Lian Li', 'O11 Dynamic EVO', 169, 179, '2022-01', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 167, maxGpuLength: 426, maxRadiator: 360, driveBays: 4, style: 'showcase', color: 'black' }],
    ['case_o11w', 'Lian Li', 'O11 Dynamic EVO RGB White', 189, 199, '2023-06', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 167, maxGpuLength: 426, maxRadiator: 360, driveBays: 4, style: 'showcase', color: 'white' }],
    ['case_h9', 'NZXT', 'H9 Flow (2025) White', 159, 169, '2025-02', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 165, maxGpuLength: 435, maxRadiator: 360, driveBays: 2, style: 'showcase', color: 'white' }],
    ['case_6500x', 'Corsair', '6500X Dual Chamber', 199, 209, '2024-06', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 190, maxGpuLength: 400, maxRadiator: 360, driveBays: 2, style: 'showcase', color: 'black' }],
    ['case_king95', 'Montech', 'King 95 Pro', 139, 149, '2023-06', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 175, maxGpuLength: 420, maxRadiator: 360, driveBays: 2, style: 'showcase', color: 'black' }],
    ['case_nv5', 'Phanteks', 'NV5 White', 129, 139, '2023-09', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 175, maxGpuLength: 415, maxRadiator: 360, driveBays: 3, style: 'showcase', color: 'white' }],
    ['case_4000d', 'Corsair', '4000D Airflow', 104, 109, '2020-09', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 170, maxGpuLength: 360, maxRadiator: 360, driveBays: 2, style: 'airflow', color: 'black' }],
    ['case_lancool217', 'Lian Li', 'Lancool 217', 109, 119, '2023-09', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 180, maxGpuLength: 400, maxRadiator: 360, driveBays: 4, style: 'airflow', color: 'white' }],
    ['case_torrent', 'Fractal Design', 'Torrent', 189, 199, '2021-10', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 188, maxGpuLength: 461, maxRadiator: 420, driveBays: 2, style: 'airflow', color: 'black' }],
    ['case_h5', 'NZXT', 'H5 Flow', 94, 99, '2022-06', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 165, maxGpuLength: 365, maxRadiator: 280, driveBays: 1, style: 'airflow', color: 'black' }],
    ['case_north', 'Fractal Design', 'North (Walnut)', 139, 149, '2022-10', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 170, maxGpuLength: 355, maxRadiator: 360, driveBays: 2, style: 'wood', color: 'black' }],
    ['case_pb501', 'be quiet!', 'Pure Base 501 Airflow', 99, 109, '2024-06', { formFactor: 'ATX', supports: ['ATX', 'mATX', 'ITX'], maxCoolerHeight: 190, maxGpuLength: 369, maxRadiator: 360, driveBays: 2, style: 'classic', color: 'black' }],
    ['case_q300l', 'Cooler Master', 'MasterBox Q300L (mATX)', 49, 59, '2018-06', { formFactor: 'mATX', supports: ['mATX', 'ITX'], maxCoolerHeight: 159, maxGpuLength: 360, maxRadiator: 240, driveBays: 1, style: 'classic', color: 'black' }],
  ]),
};
