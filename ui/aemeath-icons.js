// Studio's own 24-unit line system. No font or third-party icon set is required.
const refresh='M20 8A9 9 0 1 0 21 15M20 3V8H15';
const panel='M3 4H21V20H3Z M9 4V20';
const shapes=Object.freeze({
  devices:'M4 4H10V10H4Z M14 4H20V10H14Z M4 14H10V20H4Z M17 14V20M14 17H20',
  lighting:'M12 7a5 5 0 1 0 .01 0M12 2V4M12 20V22M2 12H4M20 12H22M5 5 6 6M18 18 19 19M5 19 6 18M18 6 19 5',
  keys:'M2 6H22V18H2Z M6 10H6.1M10 10H10.1M14 10H14.1M18 10H18.1M8 14H16',
  macros:'M3 5H20M3 12H9M3 19H9M14 10 21 15 14 20Z',
  display:'M2 4H22V17H2Z M12 17V21M7 21H17 M6 12 10 8 13 11 18 7',
  ai:'M10 3Q11 11 18 12 11 13 10 21 9 13 2 12 9 11 10 3Z M19 2V8M16 5H22',
  settings:'M3 7H7M13 7H21M3 17H12M18 17H21M10 4a3 3 0 1 0 .01 0M15 14a3 3 0 1 0 .01 0',
  gear:'M12 3a9 9 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0M12 1V3M12 21V23M1 12H3M21 12H23',
  menu:'M3 5H21M3 12H21M3 19H21',back:'M20 12H4M11 5 4 12 11 19',arrow:'M4 12H20M13 5 20 12 13 19',
  search:'M10 3a7 7 0 1 0 .01 0M15 15 21 21',copy:'M8 8H20V21H8Z M4 15V3H15',
  refresh,scan:refresh,sync:refresh,pin:'M7 4H17M8 4V10L5 14H19L16 10V4M12 14V21',
  unpin:'M8 4H17M16 4V10L19 14M8 10 5 14H14M12 14V21M3 3 21 21',
  collapse:panel+' M17 9 14 12 17 15',expand:panel+' M14 9 17 12 14 15',
  chevron:'M5 9 12 16 19 9',crumb:'M9 5 16 12 9 19',
  grid:'M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z',
  list:'M3 5H4M8 5H21M3 12H4M8 12H21M3 19H4M8 19H21',
  matrix:Array.from({length:15},(_,i)=>'M'+(4+i%5*4)+' '+(7+Math.floor(i/5)*5)+'h.25').join(' '),
  wallpaper:'M3 4H21V20H3Z M3 17 8 12 12 16 17 10 21 14M7 8H8',
  error:'M12 3 22 21H2Z M12 10V14M12 17V17.3'
});
export function appIcon(name){
  const glyph=typeof name==='string'&&Object.hasOwn(shapes,name)?shapes[name]:shapes.error;
  const size=name==='chevron'?'class="hub-chevron" width="14" height="14"':
    name==='crumb'?'class="crumb-path" width="16" height="20"':'width="20" height="20"';
  return '<svg aria-hidden="true" focusable="false" '+size+' viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="'+glyph+'"/></svg>';
}
