const nav = document.querySelector('.nav');
const toggle = nav.querySelector('.nav__toggle');
const productsMenu = nav.querySelector('.nav__item');
productsMenu.onpointerleave = () => productsMenu.classList.remove('dismissed');
productsMenu.onfocusin = () => productsMenu.classList.remove('dismissed');
const mobile = matchMedia('(max-width: 1023px)');
function menu(open) {
  nav.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
  toggle.querySelector('path').setAttribute('d',open ? 'M3 3L15 15M3 15L15 3' : 'M2 5h14M2 13h14');
  document.querySelector('main').inert = open;
  document.querySelector('footer').inert = open;
  if (open) nav.querySelector('.nav__link').focus({preventScroll:true});
}
toggle.onclick = () => menu(!nav.classList.contains('is-open'));
mobile.onchange = () => menu(false);
nav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  if (!mobile.matches) productsMenu.classList.add('dismissed');
  menu(false);
  if (link.hash) {
    const target = document.querySelector(link.hash);
    target.tabIndex = -1;
    target.focus({preventScroll:true});
  }
});
nav.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  productsMenu.classList.add('dismissed');
  menu(false);
  nav.querySelector(mobile.matches ? '.nav__toggle' : '.nav__logo').focus();
});



const one = selector => document.querySelector(selector);
const stage = one('.stage');
const choices = [...document.querySelectorAll('.choices button')];
const pictures = [...document.querySelectorAll('[data-peek-for]')];
const title = one('h1');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const lines = [
  {
    caption: one('#caption').textContent, category: one('#category').textContent,
    scene:'road', alt: one('#scene').alt,
    question: one('#question').textContent, advice: one('#advice').textContent
  },
  {
    caption:'Open-bed electric loaders for market deliveries.',
    category:'Cargo e-loaders', scene:'cargo', alt:'Cargo loader with crates on a street',
    question:'What’s your heaviest load?',
    advice:'Bring the size of your largest crate and the weight of a full delivery. Compare the bed dimensions and rated payload before choosing a loader.'
  },
  {
    caption:'Rooftop panels from Oswal, V‑Guard and Adani.',
    category:'Solar panels', scene:'close', alt:'Solar panels on a residential roof',
    question:'How much power do you use?',
    advice:'Bring your latest electricity bill and a photo of the roof. Ask which panels fit the unshaded area and what the system can produce across the seasons.'
  },
  {
    caption:'Inverters, batteries and water heaters for the home.',
    category:'Home power', scene:'electricals', alt:'Inverter, batteries and water heater',
    question:'What needs to stay on?',
    advice:'List the appliances you need during a power cut and for how many hours. For a water heater, tell us how many people share the bathroom.'
  }
];

function move(node, frames, duration, delay=0) {
  node.getAnimations().filter(a=>a instanceof Animation && !(a instanceof CSSTransition)).forEach(a=>a.cancel());
  if (reduced.matches) return;
  return node.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.2,.75,.16,1)'});
}
function lift(node, delay=0) {
  move(node,[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],420,delay);
}

// The outgoing layer is decorative. The real product state changes immediately.
let current = 0;
function select(index, direction=Math.sign(index-current)) {
  const next = (index+lines.length)%lines.length;
  if(next===current) return;
  const old = pictures[current];
  const incoming = pictures[next];
  const button = choices[next];
  const line = lines[next];
  const label = button.dataset.label;
  const leaving = old.cloneNode(false);
  one('.outgoing')?.remove();
  if(!reduced.matches && stage.getBoundingClientRect().bottom>0) {
    leaving.className = 'outgoing';
    leaving.removeAttribute('data-peek-for');
    leaving.alt = '';
    old.after(leaving);
    const exit = move(leaving,[{opacity:1,transform:'none'},{opacity:0,transform:'translateX('+(-direction*21)+'%) scale(.93)'}],285);
    exit.onfinish = ()=>leaving.remove();
  }
  current = next;
  choices.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===next)));
  pictures.forEach((item,i)=>item.hidden=i!==next);
  stage.dataset.product = button.dataset.rangeTo;
  title.textContent = label;
  one('#count').textContent = '0'+(next+1)+' / 04';
  for(const id of ['caption','category','question','advice']) one('#'+id).textContent=line[id];
  one('#explore').textContent='Explore '+label.toLowerCase();
  one('#ask').textContent='Call about '+label.toLowerCase();
  one('#scene').alt=line.alt;
  one('#scene').src='assets/img/gen-'+line.scene+'.webp';
  one('.track').style.transform='translateX('+next*100+'%)';
  if(stage.getBoundingClientRect().bottom<=0) return;
  move(title,[{opacity:0,transform:'translateY('+direction*46+'%)'},{opacity:1,transform:'none'}],525);
  move(incoming,[{opacity:0,transform:'translateX('+direction*25+'%) scale(.94)'},{opacity:1,transform:'none'}],630,75);
  lift(one('.intro'),80);
  lift(one('#count'));
}
choices.forEach((button,i)=>{
  button.onclick=()=>select(i);
  button.onkeydown=e=>{
    const dest={ArrowLeft:i-1,ArrowUp:i-1,ArrowRight:i+1,ArrowDown:i+1,Home:0,End:3}[e.key];
    if(dest===undefined) return;
    e.preventDefault();
    select(dest);
    choices[current].focus({preventScroll:true});
  };
});
document.querySelectorAll('.controls .pager button').forEach((button,i)=>{
  button.onclick=()=>select(current+(i?1:-1));
});
document.querySelectorAll('.guide-pager button').forEach((button,i)=>{
  button.onclick=()=>{
    const direction=i?1:-1;
    select(current+direction);
    const scene=one('#scene');
    move(scene,[{opacity:.25,transform:'scale(1.07) translateX('+direction*3+'%)'},{opacity:1,transform:'none'}],580);
    lift(one('#question'));
    lift(one('#advice'),55);
  };
});
document.querySelectorAll('a[data-range-to],a[data-select]').forEach(link=>{
  link.addEventListener('click',()=>select(choices.findIndex(b=>b.dataset.rangeTo===(link.dataset.rangeTo||link.dataset.select))));
});

// Follow a horizontal drag, leaving vertical movement to native page scrolling.
let start;
const carrier = one('.objects');
stage.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0 || e.target.closest('button,a')) return;
  start=[e.clientX,e.clientY];
  stage.setPointerCapture(e.pointerId);
};
stage.onpointermove=e=>{
  if(!start || !e.isPrimary || reduced.matches) return;
  const dx=e.clientX-start[0];
  if(Math.abs(dx)>Math.abs(e.clientY-start[1])) carrier.style.transform='translateX('+Math.max(-90,Math.min(dx*.55,90))+'px)';
};
function release(e) {
  if(!start || !e.isPrimary) return;
  const dx=e.clientX-start[0],dy=e.clientY-start[1];
  start=null;
  const from=carrier.style.transform;
  carrier.style.transform='';
  if(e.type==='pointerup' && Math.abs(dx)>Math.max(42,Math.abs(dy)*1.4)) select(current-Math.sign(dx));
  if(from) move(carrier,[{transform:from},{transform:'none'}],340);
}
stage.onpointercancel=stage.onpointerup=release;
reduced.onchange=()=>{
  if(!reduced.matches) return;
  document.getAnimations().forEach(a=>a.finish());
  one('.outgoing')?.remove();
  carrier.style.transform='';
};

const reveal = new IntersectionObserver(entries=>{
  for(const entry of entries) {
    if(!entry.isIntersecting) continue;
    reveal.unobserve(entry.target);
    if(entry.target.matches('figure')) {
      move(one('#scene'),[{transform:'scale(1.11)'},{transform:'none'}],980);
    } else lift(entry.target);
  }
},{threshold:.14});
document.querySelectorAll('.copy,figure,.tables>div,#visit .wrap>div').forEach(node=>reveal.observe(node));
document.querySelectorAll('details').forEach(item=>{
  item.ontoggle=()=>{if(item.open) lift(item.querySelector('p'));};
});
toggle.addEventListener('click',()=>{
  if(nav.classList.contains('is-open')) document.querySelectorAll('.nav__item').forEach((item,i)=>lift(item,i*38));
});
if(!location.hash) {
  move(title,[{transform:'translateY(36%)',opacity:0},{transform:'none',opacity:1}],610);
  move(pictures[0],[{transform:'translateX(-14%)',opacity:0},{transform:'none',opacity:1}],850,75);
  lift(one('.intro'),190);
}
