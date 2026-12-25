
'use strict';
const paths={
 discover:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 cal:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m3 0h.1M7 17h2m3 0h2',
 book:'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z',
 ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4V5Zm12 0v3m0 3v2m0 3v3',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-6v6l4 2',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 people:'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm5-3a3.5 3.5 0 0 1 0 7m1 4a4 4 0 0 1 4 4v2',
 bell:'M18 9a6 6 0 0 0-12 0c0 6-3 7-3 8h18c0-1-3-2-3-8M10 21q2 1 4 0',
 switch:'M4 8h16l-4-4M20 16H4l4 4', down:'M6 9l6 6 6-6', right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',
 check:'M5 12l4 4L19 6',close:'M6 6l12 12M18 6L6 18',plus:'M5 12h14M12 5v14',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 5 5',
 star:'m12 2 3.1 6.2L22 9.3l-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1.1Z',
 mail:'M3 5h18v14H3ZM3 6l9 7 9-7',menu:'M3 6h18M3 12h18M3 18h18',
 reset:'M3 12a9 9 0 1 1 3 7M3 5v7h7',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',
 admin:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6',
 filter:'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm4 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
 play:'M6 4l14 8-14 8Z', edit:'M5 15 17 3l4 4L9 19l-6 2ZM14 6l4 4'
};
function icon(name,size=19,fill=false){
  return `<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${paths[name]}"/></svg>`;
}
// Original geometric event posters. SVG paths keep the artwork crisp on high-DPI screens.
const art=(()=>{
  const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const colors=['#141415','#b69afa','#ff6b42','#6fdfbf','#ffc94e','#698cf7','#f5a1b8'];
  function poster(i){
    let shapes='';
    if(i===0){
      // A twisted stack of hollow, fluted rings.
      shapes=repeat(80,j=>{
        const t=j/79, x=101+224*t, y=132-80*t+38*Math.sin(2*Math.PI*t);
        return `<g transform="translate(${x} ${y}) rotate(${56-103*t})"><ellipse rx="58" ry="109" stroke="#ffda28" stroke-width="1.15" fill="#131315"/><ellipse rx="19" ry="46" stroke="#ffdb30" stroke-width="1.7" fill="#19180f"/></g>`;
      });
    } else if(i===1){
      shapes=repeat(11,j=>`<g transform="translate(${119+15*j} ${105-3*j}) rotate(${j*8-34})"><rect x="-67" y="-67" width="134" height="134" rx="14" fill="#171320" stroke="#cec0ff" stroke-width="2.3"/><rect x="-33" y="-33" width="66" height="66" rx="33" fill="#b599ff"/></g>`);
    }else if(i===2){
      shapes=`<g transform="rotate(-20 200 90)">${repeat(28,j=>`<rect x="${j*16-20}" y="${85-12-(j*17)%46}" width="9" height="${24+2*((j*17)%46)}" rx="5" fill="#ffb294"/>`)}<circle cx="226" cy="90" r="111" fill="#1b1719"/>${repeat(16,j=>`<circle cx="226" cy="90" r="${40+j*4.4}" fill="none" stroke="#514042" stroke-width="1"/>`)}<path d="M226 90 150 4 119 44ZM226 90 302 176 333 136Z" fill="#ff9576" opacity=".25"/><circle cx="226" cy="90" r="38" fill="#ff6239"/><circle cx="226" cy="90" r="7" fill="#161516"/></g>`;
    }else if(i===3){
      shapes=`<g transform="translate(213 100) rotate(-17)">${repeat(3,j=>`<g transform="translate(${45-j*22} ${34-j*17})"><rect x="-107" y="-63" width="214" height="135" rx="47" fill="#131d1c" stroke="#77edc5" stroke-width="3"/></g>`)}<path d="M-70 -60v-28m140 28v-28" stroke="#131d1c" stroke-width="7"/><circle cx="-70" cy="-89" r="9"/><circle cx="70" cy="-89" r="9"/><rect x="-83" y="-42" width="166" height="95" rx="32" fill="#75f6c4"/>${[-37,37].map(x=>`<rect x="${x-11}" y="-16" width="22" height="41" rx="11" fill="#121d1a"/>`).join('')}</g>`;
    }else{
      shapes=repeat(22,j=>`<g transform="translate(${195+42*Math.sin(j/5)},88) rotate(${j*(i+3)})"><rect x="-90" y="-62" width="180" height="124" rx="${i===4?62:5}" stroke="${colors[i]}" stroke-width="2" fill="#15151a"/></g>`);
    }
    return `<svg viewBox="0 0 400 180" class="poster" aria-hidden="true" preserveAspectRatio="xMidYMid slice" style="background:${colors[i]}">${shapes}</svg>`;
  }
  const posters=colors.map((_,i)=>poster(i));
  // Project a torus knot as a continuous ribbon of gold strokes.
  const pt=t=>{
    let r=112+51*Math.cos(3*t),x=r*Math.cos(2*t),y=r*Math.sin(2*t),z=64*Math.sin(3*t);
    return [x*.94-y*.34, (x*.34+y*.94)*.76+z*.65, z*.76-(x*.34+y*.94)*.65];
  };
  const pieces=[];
  for(let j=0;j<450;j++){
    const t=j*Math.PI*2/450, [x,y,z]=pt(t), [x1,y1,z1]=pt(t+.001);
    let dx=x1-x,dy=y1-y,dz=z1-z;
    let angle=Math.atan2(dy,dx)*180/Math.PI;
    const w=48*Math.abs(dz)/Math.hypot(dx,dy,dz)+.6;
    pieces.push([z,`<ellipse transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(2)})" rx="${w.toFixed(2)}" ry="48" stroke="rgb(255,${Math.round(201+z*.25)},${Math.round(30+z*.12)})" stroke-width="1.16" fill="#181815"/>`]);
  }
  const hero=`<svg class="ribbon" viewBox="-223 -195 446 390" aria-hidden="true"><g transform="rotate(-16)">${pieces.sort((a,b)=>a[0]-b[0]).map(p=>p[1]).join('')}</g></svg>`;
  return {hero,posters};
})();

