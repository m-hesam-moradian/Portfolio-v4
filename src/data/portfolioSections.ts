export interface ChamberConfig {
  index: string;
  id: 'summit' | 'drift' | 'iris' | 'projects' | 'research' | 'pedestal';
  hudTitle: string;
  sectionTag: string;
  scrollAt: number;
  camPos: [number, number, number];
  camTarget: [number, number, number];
}

export const DETAILED_CHAMBERS: ChamberConfig[] = [
  {
    index: '01',
    id: 'summit',
    hudTitle: 'CH.01 // GENESIS',
    sectionTag: 'BLOCKCHAIN MONUMENT',
    scrollAt: 0.0,
    camPos: [-11.21, -0.35, 9.09],
    camTarget: [0.0, 1.38, 0.0],
  },
  {
    index: '02',
    id: 'drift',
    hudTitle: 'CH.02 // ABOUT ME',
    sectionTag: 'NEURAL CORE',
    scrollAt: 0.168,
    camPos: [0.0, 1.76, 0.52],
    camTarget: [0.0, 1.75, 0.0],
  },
  {
    index: '03',
    id: 'iris',
    hudTitle: 'CH.03 // EXPERIENCE',
    sectionTag: 'CAREER TIMELINE',
    scrollAt: 0.375,
    camPos: [-4.4, -18.8, 0.35],
    camTarget: [-3.9, -24.1, -12.0],
  },
  {
    index: '04',
    id: 'projects',
    hudTitle: 'CH.04 // PROJECTS',
    sectionTag: 'SELECTED WORK // 05',
    scrollAt: 0.565,
    camPos: [1.85, -48.9, 0.25],
    camTarget: [-0.85, -48.9, -11.5],
  },
  {
    index: '05',
    id: 'research',
    hudTitle: 'CH.05 // KNOWLEDGE',
    sectionTag: 'QUANTUM STATES // 02',
    scrollAt: 0.735,
    camPos: [0.0, -85.2, -3.1],
    camTarget: [0.0, -86.0, -12.0],
  },
  {
    index: '06',
    id: 'pedestal',
    hudTitle: 'CH.06 // CONTACT',
    sectionTag: 'DIRECT UPLINK',
    scrollAt: 0.9,
    camPos: [3.05, -110.95, 0.65],
    camTarget: [2.35, -112.95, -12.0],
  },
];
