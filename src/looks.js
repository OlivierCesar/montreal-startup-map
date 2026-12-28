// Three trial looks, on ?look=density, ?look=mosaic and ?look=stack. Without it the site is unchanged.
// Colours, type and timing come from the taste canvas in taste/map-layers.
export const LOOKS = { density: 'Density', mosaic: 'Mosaic', stack: 'Stack' };
const asked = new URLSearchParams(location.search).get('look');
export const LOOK = Object.hasOwn(LOOKS, asked) ? asked : null;
// ?look=room is the site as it is, element for element, in the same colours and type as the three.
export const ROOM = asked === 'room', SKINNED = !!LOOK || ROOM;
if (SKINNED) document.documentElement.dataset.look = asked;
// Three steps per layer: some, more, most. Always in this order, never a smooth gradient.
export const RAMPS = {
  startup: ['#6CC6F8', '#328CFE', '#3140FB'], company: ['#8ADFD6', '#2AB5A6', '#0B8478'], accelerator: ['#FDCB93', '#FC9A3F', '#EE5B12'], vc: ['#8FEDBE', '#46D98C', '#17A34E'],
  space: ['#FEE49A', '#FBC93F', '#E79F00'], lab: ['#CBB2FC', '#A162F9', '#6423E0'], support: ['#FDB8E4', '#F364C0', '#D3178F'], all: ['#FBB588', '#FCA148', '#F83734'],
};
export const GROUND = '#F9FBFB', LAND = '#D7D8DE', FAR = '#EEF0F3', INK = '#121314';
const road = '#F1F2F5';
export const SKIN = { land: LAND, block: LAND, park: LAND, water: GROUND, wave: GROUND, fog: GROUND, building: '#C9CBD3', minor: '#E7E8EC', rail: LAND, street: road, highway: road, roadText: '#585D6B', placeText: '#40434D', halo: '#F9FBFB', label: INK, labelHalo: '#F9FBFB', cells: 0 };
export const ROOMS = {
  light: { land: LAND, far: '#EBEDF1', block: '#D2D4DB', park: '#CCD5D3', water: GROUND, wave: '#DFE6EC', fog: GROUND, building: '#C6C8D1', minor: '#E6E7EC', rail: '#C6C8D1', street: '#EEEFF3', highway: '#FBFCFD', roadText: '#585D6B', placeText: '#2B2D34', halo: '#F3F4F7', label: INK, labelHalo: GROUND, cells: 1 },
  dark: { land: '#2B2D35', far: '#1B1C21', block: '#2F313A', park: '#27322F', water: '#101114', wave: '#1F2229', fog: '#101114', building: '#393C46', minor: '#363943', rail: '#3D404B', street: '#40434F', highway: '#525664', roadText: '#9BA0AE', placeText: '#DCDEE5', halo: '#17181C', label: '#FFFFFF', labelHalo: '#101114', cells: 1 },
};
