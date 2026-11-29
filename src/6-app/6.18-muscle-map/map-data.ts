// 6.18 muscle-map — the body regions as data: which primary muscles feed each, its 5.4 group, and its plain shapes front and back
import type { Group } from '../../2-training/2.1-exercise-library/index';

export type Region = 'chest' | 'shoulders' | 'arms' | 'back' | 'core' | 'glutes' | 'quads' | 'hamstrings' | 'calves';
export const REGIONS: Region[] = ['chest', 'shoulders', 'arms', 'back', 'core', 'glutes', 'quads', 'hamstrings', 'calves'];
export const LABEL: Record<Region, string> = {
  chest: 'Chest', shoulders: 'Shoulders', arms: 'Arms', back: 'Back', core: 'Core', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};
/** The 2.1 primary-muscle names, by region. */
export const MUSCLE_REGION: Record<string, Region> = {
  chest: 'chest', shoulders: 'shoulders', neck: 'shoulders', biceps: 'arms', triceps: 'arms', forearms: 'arms',
  lats: 'back', 'middle back': 'back', traps: 'back', 'lower back': 'back', abdominals: 'core',
  glutes: 'glutes', abductors: 'glutes', quadriceps: 'quads', adductors: 'quads', hamstrings: 'hamstrings', calves: 'calves',
};
/** The 5.4 group whose weekly range judges the region (the four leg regions share "legs"; core is not ranged). */
export const REGION_GROUP: Record<Region, Group> = {
  chest: 'chest', shoulders: 'shoulders', arms: 'arms', back: 'back', core: 'core', glutes: 'legs', quads: 'legs', hamstrings: 'legs', calves: 'legs',
};

/** Plain geometric shapes on a 100 × 200 figure: [x, y, width, height] rectangles with rounded corners. Front and back views. */
type Box = [x: number, y: number, w: number, h: number];
export const OUTLINE: Box[] = [[38, 4, 24, 26], [30, 32, 40, 70], [14, 34, 14, 64], [72, 34, 14, 64], [32, 102, 16, 92], [52, 102, 16, 92]];
export const FRONT: [Region, Box[]][] = [
  ['shoulders', [[24, 32, 12, 12], [64, 32, 12, 12]]], ['chest', [[34, 40, 32, 18]]], ['arms', [[14, 46, 12, 44], [74, 46, 12, 44]]],
  ['core', [[38, 60, 24, 36]]], ['quads', [[33, 106, 14, 46], [53, 106, 14, 46]]], ['calves', [[34, 158, 12, 30], [54, 158, 12, 30]]],
];
export const BACK: [Region, Box[]][] = [
  ['shoulders', [[24, 32, 12, 12], [64, 32, 12, 12]]], ['back', [[34, 36, 32, 52]]], ['arms', [[14, 46, 12, 44], [74, 46, 12, 44]]],
  ['glutes', [[33, 90, 34, 16]]], ['hamstrings', [[33, 110, 14, 42], [53, 110, 14, 42]]], ['calves', [[34, 158, 12, 30], [54, 158, 12, 30]]],
];
