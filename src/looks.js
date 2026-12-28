// Three trial looks, on ?look=density, ?look=mosaic and ?look=stack. Without it the site is unchanged.
// Colours, type and timing come from the taste canvas in taste/map-layers.
export const LOOKS = { density: 'Density', mosaic: 'Mosaic', stack: 'Stack' };
const asked = new URLSearchParams(location.search).get('look');
export const LOOK = Object.hasOwn(LOOKS, asked) ? asked : null;
if (LOOK) document.documentElement.dataset.look = LOOK;
// Three steps per layer: some, more, most. Always in this order, never a smooth gradient.
export const RAMPS = {
  startup: ['#6CC6F8', '#328CFE', '#3140FB'], company: ['#8ADFD6', '#2AB5A6', '#0B8478'], accelerator: ['#FDCB93', '#FC9A3F', '#EE5B12'], vc: ['#8FEDBE', '#46D98C', '#17A34E'],
  space: ['#FEE49A', '#FBC93F', '#E79F00'], lab: ['#CBB2FC', '#A162F9', '#6423E0'], support: ['#FDB8E4', '#F364C0', '#D3178F'], all: ['#FBB588', '#FCA148', '#F83734'],
};
export const GROUND = '#F9FBFB', LAND = '#D7D8DE', FAR = '#EEF0F3', INK = '#121314';
const road = '#F1F2F5';
export const SKIN = { land: LAND, block: LAND, park: LAND, water: GROUND, wave: GROUND, fog: GROUND, building: '#C9CBD3', minor: '#E7E8EC', rail: LAND, street: road, highway: road, roadText: '#585D6B', placeText: '#40434D', halo: '#F9FBFB', label: INK, labelHalo: '#F9FBFB', cells: 0 };
