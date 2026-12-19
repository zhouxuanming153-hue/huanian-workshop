/* The painted scenery is a fixed clean plate. Every moving object has its own
   transparent PNG and transform, in a common 1672 × 941 design space. */
window.FestivalMotion = (() => {
  const WIDTH = 1672;
  const HEIGHT = 941;
  const ASSETS = 'assets/motion/';
  let cancel = null;

  // [src, x, y, width, height, motion, period, degrees, delay, options]
  const skyLanterns = [
    [1050,14,12], [1091,48,41], [1160,-14,29], [1188,107,15],
    [1288,151,19], [1325,184,11], [1420,230,13], [379,200,15],
    [507,368,22], [480,346,10], [568,413,16], [1330,366,23],
    [1251,422,11], [1310,385,9], [1224,445,8]
  ].map(([x,y,w], index) => ['sky-lantern',x,y,w,w*1.09,'float',7.2+index%5*1.35,3+index%4,-index*1.37,{opacity:w<16?.58:.88}]);

  const nightObjects = [
    ...skyLanterns,
    ['red-tassel',449,53,35,117,'sway',6.6,3.8,-2.1],
    ['red-tassel',1256,7,31,105,'sway',7.2,4.1,-4.2],
    ['red-knot',1209,-23,37,83,'sway',6.1,3.1,-1.1],
    ['red-lantern',213,45,106,182,'sway',5.7,3.8,-3.1],
    ['red-lantern',1301,42,105,180,'sway',6.3,3.5,-1.7],
    ['red-lantern',1405,88,100,171,'sway',7.4,3.3,-5.4],
    ['gold-koi',800,813,90,92,'swim',11,5,-3.4,{opacity:.83,tilt:18}],
    ['gold-koi',939,858,112,114,'swim',13,5,-7.2,{mirror:true,opacity:.78,tilt:-18}],
    // The nearest two palace lanterns pass in front of the smaller hanging lights.
    ['palace-lantern',-51,15,313,750,'sway',6.4,1.8,-1.2],
    ['palace-lantern',1428,57,294,704,'sway',7.6,2.1,-4.6,{mirror:true}]
  ];

  const dayObjects = [
    // Each kite and its string rotate about the far end of the string, so the
    // tether remains attached to the roof or the bank while the kite drifts.
    ['kite-right',209,121,253,180,'kite',7.1,2.5,-1.7,{tether:[225,328,.76,.39]}],
    ['kite-small',407,225,72,46,'kite',5.6,2.9,-4.0,{tether:[344,363,.72,.48]}],
    ['kite-left',1265,132,281,164,'kite',7.6,2.6,-3.4,{tether:[1447,351,.25,.46]}],
    ['kite-small',1313,260,59,38,'kite',6.4,3.0,-5,{mirror:true,tether:[1458,358,.25,.46]}],
    ['day-tassel',453,59,30,106,'sway',5.8,4.8,-2.1],
    ['day-tassel',1234,-2,31,114,'sway',7.8,3.5,-3.4],
    ['day-tassel',1272,10,27,103,'sway',6.5,3.8,-1.4],
    ['day-knot',72,19,80,201,'sway',6.2,3.0,-.2],
    ['day-knot',1542,74,73,183,'sway',6.8,3.6,-1.2],
    ['day-koi',798,810,85,60,'swim',10.5,4,-1.2,{tilt:15,opacity:.89}],
    ['day-koi',892,851,91,65,'swim',12.7,4,-5.5,{mirror:true,tilt:-16,opacity:.87}],
    ['day-koi',993,879,64,46,'swim',9.4,4,-7.3,{mirror:true,tilt:-17,opacity:.78}]
  ];

  // Gold and vermilion have the same original night illustration. Jade uses a
  // separate restored blue-green plate; all three share the foreground artwork.
  const profiles = {
    gold: { plate:'night-plate.jpg', objects:nightObjects, night:true, glow:.56, alignment:.48 },
    vermilion: { plate:'night-plate.jpg', objects:nightObjects, night:true, glow:.72, alignment:.48 },
    jade: { plate:'jade-plate.jpg', objects:nightObjects, night:true, glow:.51, alignment:.48 },
    daylight: { plate:'day-plate.jpg', objects:dayObjects, night:false, glow:0, alignment:.42 }
  };

  // Installed street lanterns and windows are fixed in the painted plate;
  // their illumination is a separate, individually timed light layer.
  const streetLights = [
    [178,454,27],[215,464,24],[273,450,29],[345,469,24],
    [237,604,29],[340,614,25],[403,624,28],[444,630,18],
    [509,726,23],[589,584,17],[611,590,16],[646,589,15],
    [678,582,13],[711,587,12],[750,605,12],[704,645,10],
    [744,648,10],[789,653,9],[910,676,21],[1108,678,20],
    [1189,640,12],[1213,640,12],[1233,642,15],[1255,640,12],
    [1308,612,12],[1326,611,12],[1346,604,13],[1291,679,15],
    [1343,684,16],[1405,680,17],[1455,682,17],[1486,681,15],
    [1489,638,14],[1511,626,17],[1540,618,27],[1410,706,18],[1025,696,9]
  ];
  const reflections = [
    [660,781,36],[734,774,26],[808,790,27],[881,770,20],[952,773,33],[1020,775,25],
    [1107,784,36],[1185,778,27],[1280,789,32],[1380,798,26],[720,844,37],[835,864,43],
    [960,837,46],[1039,883,38],[1150,863,42],[1240,828,36],[1312,867,29]
  ];

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.alt = '';
      image.draggable = false;
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unable to load ' + src));
      image.src = ASSETS + src;
    });
  }

  function setBox(el,x,y,w,h) {
    Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  }

  function objectLayer(object, assets, index) {
    const [name,x,y,w,h,motion,period,angle,delay,options={}] = object;
    const layer = document.createElement('div');
    layer.className = 'festival-object festival-' + motion;
    layer.dataset.motionObject = name;
    layer.dataset.layerIndex = String(index);
    setBox(layer,x,y,w,h);
    layer.style.setProperty('--period',period+'s');
    layer.style.setProperty('--delay',delay+'s');
    layer.style.setProperty('--angle',angle+'deg');
    layer.style.setProperty('--drift',(8+index%4*3)+'px');
    if (options.opacity !== undefined) layer.style.opacity = String(options.opacity);
    if (options.tether) {
      const [ax,ay,u,v] = options.tether;
      const startX = u*w, startY = v*h;
      const endX = ax-x, endY = ay-y;
      const line = document.createElement('span');
      line.className = 'festival-kite-string';
      line.style.left = startX+'px';
      line.style.top = startY+'px';
      const dx=endX-startX,dy=endY-startY;
      line.style.width = Math.hypot(dx,dy)+'px';
      line.style.transform = `rotate(${Math.atan2(dy,dx)}rad)`;
      layer.style.transformOrigin = `${endX}px ${endY}px`;
      layer.append(line);
    }
    const image = assets.get(name+'.png').cloneNode();
    image.className = 'festival-sprite';
    if (options.mirror || options.tilt) image.style.transform = `scaleX(${options.mirror?-1:1}) rotate(${options.tilt||0}deg)`;
    layer.append(image);
    return layer;
  }

  function lightLayer(x,y,r,index,profile) {
    const light = document.createElement('i');
    light.className = 'festival-street-light';
    light.dataset.lightIndex = String(index);
    setBox(light,x-r*1.5,y-r*1.5,r*3,r*3);
    light.style.setProperty('--glow',String(profile.glow));
    light.style.setProperty('--period',(3.1+(index*13%29)*.21)+'s');
    light.style.setProperty('--delay',(-index*1.217)+'s');
    return light;
  }

  function reflectionLayer(x,y,r,index,daylight) {
    const reflection = document.createElement('i');
    reflection.className = 'festival-water-light';
    setBox(reflection,x-r,y,r*2,daylight?3:2);
    reflection.style.setProperty('--period',(4.8+index%5*.67)+'s');
    reflection.style.setProperty('--delay',(-index*1.18)+'s');
    return reflection;
  }

  function start(scene, style = 'gold') {
    stop();
    if (!scene) return;
    const profile = profiles[style] || profiles.gold;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;
    let plane = null;
    let observer = null;
    const reduced = () => motion.matches || document.documentElement.dataset.motion === 'reduced';

    function sizePlane() {
      if (!plane) return;
      const w=scene.clientWidth,h=scene.clientHeight;
      if (!w || !h) return;
      const scale=Math.max(w/WIDTH,h/HEIGHT);
      const x=(w-WIDTH*scale)/2,y=(h-HEIGHT*scale)*profile.alignment;
      plane.style.transform=`translate(${x}px, ${y}px) scale(${scale})`;
    }
    function syncMotion() {
      if (!plane) return;
      plane.hidden = reduced();
      scene.classList.toggle('has-festival-motion',!reduced());
      plane.classList.toggle('is-paused',document.hidden);
    }
    const files = [...new Set([profile.plate,...profile.objects.map(object=>object[0]+'.png')])];
    // Keep the original complete illustration visible until every new layer has
    // loaded, then swap the entire composition at once (no incomplete frame).
    Promise.all(files.map(async file=>[file,await loadImage(file)])).then(entries=>{
      if (disposed || !scene.isConnected) return;
      const assets = new Map(entries);
      plane = document.createElement('div');
      plane.className = 'festival-plane';
      plane.dataset.effect = profile.night?'lantern':'daylight';
      plane.dataset.theme = style;
      plane.setAttribute('aria-hidden','true');
      const plate = assets.get(profile.plate);
      plate.className = 'festival-plate';
      plane.append(plate);
      if (profile.night) streetLights.forEach(([x,y,r],index)=>plane.append(lightLayer(x,y,r,index,profile)));
      reflections.forEach(([x,y,r],index)=>plane.append(reflectionLayer(x,y,r,index,!profile.night)));
      profile.objects.forEach((object,index)=>plane.append(objectLayer(object,assets,index)));
      plane.hidden = true;
      scene.insertBefore(plane,scene.querySelector('.brocade-glimmer'));
      sizePlane();
      syncMotion();
      observer = typeof ResizeObserver==='function'?new ResizeObserver(sizePlane):null;
      observer?.observe(scene);
      if(!observer)window.addEventListener('resize',sizePlane);
    }).catch(error=>{
      if(!disposed)console.warn('画年场景图层加载失败，使用完整原图。',error.message);
    });
    motion.addEventListener('change',syncMotion);
    document.addEventListener('visibilitychange',syncMotion);
    cancel = () => {
      disposed = true;
      observer?.disconnect();
      window.removeEventListener('resize',sizePlane);
      motion.removeEventListener('change',syncMotion);
      document.removeEventListener('visibilitychange',syncMotion);
      plane?.remove();
      scene.classList.remove('has-festival-motion');
    };
  }

  function stop() { if (cancel) { cancel(); cancel=null; } }
  return { start, stop };
})();
