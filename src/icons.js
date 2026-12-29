const paths = {
  menu:'M4 6h16M4 12h16M4 18h16',
  academy:'M2 9 12 3l10 6H2Zm3 3v6m4-6v6m6-6v6m4-6v6M2 21h20',
  box:'M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2Zm0 20V12L3 7m9 5 9-5M7.5 4.5l9.2 5',
  walk:'M14 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm-8 7 1-3 5-2 3 4 4 1M12 7l-2 7 5 2 1 6M10 14l-2 5-4 2',
  fly:'M22 2 2 10l8 3 3 8 9-19Zm-12 11L22 2',
  search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2.2 5.4 5.6 5.6',
  plus:'M12 4v16M4 12h16',minus:'M4 12h16',close:'M5 5l14 14M19 5 5 19',
  expand:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
  collapse:'M3 8h5V3m8 0v5h5M8 21v-5H3m18 0h-5v5',
  home:'m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9',
  label:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  play:'M7 4v16l13-8Z',pause:'M7 5h3v14H7zm7 0h3v14h-3z',
  pano:'M2 5q10 4 20 0v14q-10-4-20 0ZM7 13l3-3 4 4 2-2 2 2',
  external:'M6 18 18 6M8 6h10v10',up:'m5 15 7-7 7 7',down:'m5 9 7 7 7-7',
  lake:'M2 7q2-3 5 0t5 0 5 0 5 0M2 12q2-3 5 0t5 0 5 0 5 0M2 17q2-3 5 0t5 0 5 0 5 0',
  dorm:'M4 21V3h16v18H4Zm4-13h1m6 0h1m-8 4h1m6 0h1m-6 9v-5h4v5',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  ball:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2v20M5 5q8 7 0 14M19 5q-8 7 0 14',
  tree:'m12 2-7 9h3l-5 6h18l-5-6h3ZM12 17v5',
  layers:'m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5',
};
export function icon(key) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" fill="${['play','pause'].includes(key)?'currentColor':'none'}"><path d="${paths[key]}"/></svg>`;
}

export function pin(item) {
  const style = ({
    'scene-1':['lake','#099da3'], 'scene-2':['lake','#099da3'],
    'scene-8':['ball','#ea7137'], 'scene-6':['tree','#209761'], 'building-25':['book','#225fe5'],
    'scene-4':['tree','#209761'], 'building-28':['ball','#ea7137'],
  })[item.id] || (item.category==='dorm' ? ['dorm','#8061cf'] : [item.type==='scene'?'label':'academy','#286ae3']);
  return `<i style="background:${style[1]}">${icon(style[0])}</i>`;
}

