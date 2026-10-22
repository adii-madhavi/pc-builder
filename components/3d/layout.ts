/**
 * World-space layout of the 3D build (1 unit ≈ 200 mm).
 *
 * Mid-tower case viewed from its glass side:
 *   +x = front of the case (intake fans), -x = rear (I/O, exhaust)
 *   +y = up, +z = glass side panel, motherboard tray at z ≈ -0.45
 */
export type Vec3 = [number, number, number];

export const CASE = { width: 2.1, height: 2.4, depth: 1.05, floor: -1.2 };

/** Motherboard is a vertical plate on the tray; its front face sits at BOARD_FACE_Z. */
export const BOARD = { center: [-0.325, 0.05, -0.42] as Vec3, size: [1.25, 1.5, 0.05] as Vec3 };
export const BOARD_FACE_Z = BOARD.center[2] + BOARD.size[2] / 2;

export const SOCKET: Vec3 = [-0.45, 0.42, BOARD_FACE_Z];
export const RAM_SLOT_X = [-0.11, -0.055, 0.03, 0.085];
export const RAM_Y = 0.4;
export const PCIE_Y = -0.15;

/** M.2 slots on the board (NVMe drives), in fill order. */
export const M2_SLOTS: Vec3[] = [
  [-0.45, 0.08, BOARD_FACE_Z + 0.012],
  [-0.45, -0.5, BOARD_FACE_Z + 0.012],
  [-0.02, -0.5, BOARD_FACE_Z + 0.012],
  [-0.45, -0.62, BOARD_FACE_Z + 0.012],
];

/** 2.5"/3.5" drive bays under the PSU shroud at the front (SATA drives). */
export const DRIVE_BAYS: Vec3[] = [0, 1, 2, 3, 4, 5].map(i => [i < 3 ? 0.62 : 0.17, -1.1 + (i % 3) * 0.105, 0.0]);

export const PSU = { position: [-0.6, -0.98, -0.08] as Vec3, size: [0.66, 0.34, 0.62] as Vec3 };
export const SHROUD_TOP_Y = -0.76;

/** Converts a GPU length in mm to scene units (clamped to fit the case). */
export const gpuLength = (mm?: number) => Math.min(1.75, Math.max(0.9, (mm ?? 300) / 265));

export interface CameraView { position: Vec3; target: Vec3 }

export const VIEWS: Record<string, CameraView> = {
  overview: { position: [2.6, 1.5, 4.2], target: [0, -0.05, 0] },
  glass: { position: [0, 0.15, 4.6], target: [0, -0.05, 0] },
  front: { position: [4.6, 0.4, 0.6], target: [0, -0.05, 0] },
  top: { position: [0.01, 4.8, 0.6], target: [0, -0.1, 0] },
  rear: { position: [-4.2, 0.9, 2.0], target: [0, 0, 0] },
};

/** Pulled-back framing so exploded parts stay on screen. */
export const EXPLODED_VIEW: CameraView = { position: [3.4, 1.8, 6.2], target: [-0.2, -0.1, 0.7] };

/** Close-up framing used by the guided assembly and when inspecting a part. */
export const FOCUS: Record<string, CameraView> = {
  case: VIEWS.overview,
  psu: { position: [-0.2, -0.4, 2.4], target: [-0.5, -0.95, -0.1] },
  motherboard: { position: [0.4, 0.4, 3.0], target: [-0.3, 0.05, -0.4] },
  cpu: { position: [-0.2, 0.75, 1.4], target: [-0.45, 0.42, -0.4] },
  cooler: { position: [0.5, 1.0, 2.2], target: [-0.45, 0.42, -0.2] },
  ram: { position: [1.1, 1.35, 1.9], target: [0.0, 0.4, -0.35] },
  storage: { position: [0.6, -0.3, 2.4], target: [0.1, -0.7, -0.3] },
  gpu: { position: [0.6, -0.1, 2.6], target: [-0.2, -0.3, -0.15] },
};
