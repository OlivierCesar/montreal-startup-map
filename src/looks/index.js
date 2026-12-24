// The design versions under /v/. Each one is a page that loads the same app with another look.
// The live page has no data-look, so LOOK is empty there and every hook falls back to the original design.
const F = { startup: ['#2F5D8C', '#fff'], accelerator: ['#8C5A2E', '#fff'], vc: ['#5B7A3A', '#fff'], space: ['#DBA531', '#141413'], lab: ['#6E4F93', '#fff'], support: ['#A8456B', '#fff'] };
const G = { startup: ['#737373', '#fff'], accelerator: ['#FF990A', '#171717'], vc: ['#297A3A', '#fff'], space: ['#0072F5', '#fff'], lab: ['#8E4EC6', '#fff'], support: ['#EA3E83', '#171717'] };
const S = { startup: ['#62AEF0', '#02093A'], accelerator: ['#F64932', '#02093A'], vc: ['#2A9D78', '#02093A'], space: ['#FFB110', '#02093A'], lab: ['#9A73DE', '#02093A'], support: ['#F28CB8', '#02093A'] };
const LOOKS = {
  'field-guide': {
    types: F, font: 'Geist Variable', places: 'Plate Serif', load: ['600 20px "Plate Serif"', '600 14px "Geist Mono Variable"'],
    draw: 'plate', pill: ['#141413', '#FAF9F5'], waves: true, bottom: 262,
    cells: { swap: true, dots: [.2, .29, .38], levels: [.5, .62, .75] },
    maps: {
      light: { land: '#F0EEE6', block: '#EBE8DD', park: '#DDE2CB', water: '#D3DFDC', wave: '#B4C8C5', building: '#E5E1D5', minor: '#E2DED1', rail: '#D3CEBF', street: '#DAD5C6', highway: '#CBC5B3', roadText: '#87867F', placeText: '#3D3D3A', halo: '#F0EEE6', label: '#141413', labelHalo: '#F0EEE6', cells: 1 },
      dark: { land: '#1A1A18', block: '#1E1E1B', park: '#20251B', water: '#1C2827', wave: '#2C3D3B', building: '#262521', minor: '#282723', rail: '#2E2D28', street: '#322F29', highway: '#423E35', roadText: '#87867F', placeText: '#C2C0B6', halo: '#1A1A18', label: '#FAF9F5', labelHalo: '#1A1A18', cells: .9 },
    },
  },
  grid: {
    types: G, font: 'Geist Variable', load: ['600 14px "Geist Mono Variable"'],
    draw: 'block', pill: ['#171717', '#FFFFFF'], rail: true, top: 132, bottom: 40,
    cells: { swap: true, gap: .3, levels: [.14, .3, .55] },
    maps: {
      light: { land: '#FAFAFA', block: '#F5F5F5', park: '#F1F4F1', water: '#E6E8EA', building: '#EFEFEF', minor: '#EDEDED', rail: '#E0E0E0', street: '#E2E2E2', highway: '#D0D0D0', roadText: '#8F8F8F', placeText: '#4D4D4D', halo: '#FAFAFA', label: '#171717', labelHalo: '#FFFFFF', cells: 1 },
      dark: { land: '#0A0A0A', block: '#0E0E0E', park: '#0D110E', water: '#17191B', building: '#161616', minor: '#191919', rail: '#222222', street: '#232323', highway: '#333333', roadText: '#7C7C7C', placeText: '#A1A1A1', halo: '#0A0A0A', label: '#EDEDED', labelHalo: '#0A0A0A', cells: .95 },
    },
  },
  scrapbook: {
    types: S, font: 'Inter Variable', places: 'Newsreader Variable', load: ['700 14px "Inter Variable"'],
    draw: 'sticker', pill: ['#0075DE', '#FFFFFF'], bottom: 258,
    cells: { swap: true, dots: [.42, .5, .58], levels: [.16, .26, .4] },
    maps: {
      light: { land: '#F6F5F4', block: '#F1EFEC', park: '#DFEEDB', water: '#CDE5F8', building: '#ECE9E5', minor: '#EBE8E4', rail: '#DDD9D3', street: '#FFFFFF', highway: '#FBE3B4', roadText: '#8A8580', placeText: '#37352F', halo: '#F6F5F4', label: '#02093A', labelHalo: '#FFFFFF', cells: 1 },
      dark: { land: '#0A1030', block: '#0D1437', park: '#0F2036', water: '#16285A', building: '#151C44', minor: '#161D45', rail: '#1E2650', street: '#212A57', highway: '#4A4468', roadText: '#8189B5', placeText: '#C3C9EA', halo: '#0A1030', label: '#FFFFFF', labelHalo: '#0A1030', cells: .9 },
    },
  },
};
export const LOOK = LOOKS[document.documentElement.dataset.look] ?? {};
// Pages under /v/ use the logos and map tiles of the live page.
export const ROOT = new URL(document.documentElement.dataset.root || './', document.baseURI);
