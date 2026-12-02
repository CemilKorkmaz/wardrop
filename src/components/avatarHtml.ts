import type { LookItem } from '../types';

export function buildAvatarHtml(threeSource: string, initialLook: LookItem[], avatarColor: string) {
  const safeLook = JSON.stringify(initialLook).replace(/</g, '\\u003c');
  const safeColor = JSON.stringify(avatarColor);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html,body,#stage{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;touch-action:none}
  canvas{display:block;width:100%;height:100%}
  #hint{position:fixed;bottom:10px;left:0;right:0;text-align:center;color:#9b858e;font:500 11px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;pointer-events:none;letter-spacing:.2px}
</style>
</head>
<body>
<div id="stage"></div>
<div id="hint">Döndürmek için sürükle</div>
<script>${threeSource}</script>
<script>
(function(){
  var look = ${safeLook};
  var avatarColor = ${safeColor};
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 1.25, 7.6);
  camera.lookAt(0, 1.05, 0);
  var renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('stage').appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xfff8f5, 0xc9b7bd, 2.2));
  var key = new THREE.DirectionalLight(0xffffff, 2.7);
  key.position.set(3, 6, 5);
  key.castShadow = true;
  key.shadow.mapSize.width = 1024;
  key.shadow.mapSize.height = 1024;
  scene.add(key);
  var rim = new THREE.DirectionalLight(0xf2c9d4, 1.3);
  rim.position.set(-4, 3, -3);
  scene.add(rim);

  var floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 48),
    new THREE.MeshStandardMaterial({ color:0xeadde0, transparent:true, opacity:0.5, roughness:1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.79;
  floor.receiveShadow = true;
  scene.add(floor);

  var avatar = new THREE.Group();
  avatar.position.y = 0.12;
  scene.add(avatar);
  var body = new THREE.Group();
  avatar.add(body);
  var clothes = new THREE.Group();
  avatar.add(clothes);

  var skin = new THREE.MeshStandardMaterial({ color:avatarColor, roughness:0.78 });
  var skinLight = new THREE.MeshStandardMaterial({ color:avatarColor, roughness:0.82 });
  var hair = new THREE.MeshStandardMaterial({ color:0x493338, roughness:0.9 });
  var dark = new THREE.MeshStandardMaterial({ color:0x392b30, roughness:0.7 });

  function mesh(geometry, material, parent, x, y, z) {
    var m = new THREE.Mesh(geometry, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    (parent || body).add(m);
    return m;
  }
  function capsule(radius, length, material, parent, x, y, z) {
    return mesh(new THREE.CapsuleGeometry(radius, length, 8, 20), material, parent, x, y, z);
  }

  // Elegant, deliberately stylized 3D avatar.
  var head = mesh(new THREE.SphereGeometry(0.43, 32, 24), skin, body, 0, 2.75, 0);
  head.scale.set(0.9, 1.06, 0.92);
  var neck = capsule(0.14, 0.2, skin, body, 0, 2.25, 0);
  var torso = capsule(0.45, 0.68, skinLight, body, 0, 1.72, 0);
  torso.scale.set(1, 1, 0.62);
  var hips = mesh(new THREE.SphereGeometry(0.44, 24, 18), skinLight, body, 0, 1.05, 0);
  hips.scale.set(1.06, 0.72, 0.66);

  var hairCap = mesh(new THREE.SphereGeometry(0.445, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, body, 0, 2.83, -0.015);
  hairCap.scale.set(0.94, 1.05, 0.95);
  var bun = mesh(new THREE.SphereGeometry(0.21, 24, 18), hair, body, 0, 2.98, -0.34);
  bun.scale.set(1, 0.9, 0.85);

  [-1,1].forEach(function(side){
    var eye = mesh(new THREE.SphereGeometry(0.027, 12, 10), dark, body, side * 0.135, 2.78, 0.374);
    eye.scale.set(1, 0.75, 0.5);
    var arm = capsule(0.105, 0.72, skin, body, side * 0.56, 1.66, 0);
    arm.rotation.z = side * -0.12;
    var hand = mesh(new THREE.SphereGeometry(0.12, 18, 14), skin, body, side * 0.64, 1.08, 0.01);
    hand.scale.set(0.8, 1.12, 0.72);
    capsule(0.16, 0.95, skinLight, body, side * 0.22, 0.32, 0);
    var foot = mesh(new THREE.SphereGeometry(0.18, 20, 14), skinLight, body, side * 0.22, -0.53, 0.08);
    foot.scale.set(0.88, 0.55, 1.35);
  });

  var smile = mesh(new THREE.TorusGeometry(0.085, 0.009, 8, 24, Math.PI), dark, body, 0, 2.62, 0.375);
  smile.rotation.z = Math.PI;

  function garmentMaterial(item) {
    var material = new THREE.MeshStandardMaterial({
      color: item.color || '#C8A2A0',
      roughness: 0.84,
      metalness: 0.01
    });
    if (item.image_url) {
      var loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(item.image_url, function(texture){
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        material.map = texture;
        material.color.set('#ffffff');
        material.needsUpdate = true;
      }, undefined, function(){});
    }
    return material;
  }

  function addTop(item, layer) {
    var material = garmentMaterial(item);
    var top = capsule(layer ? 0.51 : 0.485, layer ? 0.74 : 0.67, material, clothes, 0, 1.73, 0);
    top.scale.set(1, 1, layer ? 0.7 : 0.66);
    [-1,1].forEach(function(side){
      var sleeve = capsule(layer ? 0.14 : 0.132, layer ? 0.37 : 0.31, material, clothes, side * 0.54, 1.96, 0);
      sleeve.rotation.z = side * -0.16;
    });
    if (layer) {
      var panel = mesh(new THREE.BoxGeometry(0.035, 0.73, 0.025), new THREE.MeshStandardMaterial({color:0xd8bd9e,metalness:.4,roughness:.4}), clothes, 0, 1.73, 0.36);
      panel.material.transparent = true;
      panel.material.opacity = 0.8;
    }
  }

  function addPants(item) {
    var material = garmentMaterial(item);
    [-1,1].forEach(function(side){
      var leg = capsule(0.185, 0.99, material, clothes, side * 0.22, 0.34, 0);
      leg.scale.set(1, 1, 0.94);
    });
    var waist = mesh(new THREE.CylinderGeometry(0.43, 0.45, 0.26, 28), material, clothes, 0, 1.08, 0);
    waist.scale.z = 0.68;
  }

  function addSkirt(item, long) {
    var material = garmentMaterial(item);
    var skirt = mesh(new THREE.CylinderGeometry(0.43, long ? 0.69 : 0.62, long ? 1.2 : 0.78, 32, 1, false), material, clothes, 0, long ? 0.78 : 1.0, 0);
    skirt.scale.z = 0.76;
  }

  function addDress(item) {
    addTop(item, false);
    addSkirt(item, true);
  }

  function addShoes(item) {
    var material = garmentMaterial(item);
    [-1,1].forEach(function(side){
      var shoe = mesh(new THREE.SphereGeometry(0.2, 22, 16), material, clothes, side * 0.22, -0.55, 0.11);
      shoe.scale.set(0.9, 0.63, 1.45);
      var sole = mesh(new THREE.BoxGeometry(0.29, 0.055, 0.48), new THREE.MeshStandardMaterial({color:0xf4efeb,roughness:.8}), clothes, side * 0.22, -0.66, 0.13);
      sole.material.transparent = true;
      sole.material.opacity = 0.9;
    });
  }

  function addBag(item) {
    var material = garmentMaterial(item);
    var bag = mesh(new THREE.BoxGeometry(0.48, 0.46, 0.2), material, clothes, 0.75, 0.95, 0.02);
    bag.rotation.z = -0.08;
    var handle = mesh(new THREE.TorusGeometry(0.18, 0.027, 10, 24, Math.PI), material, clothes, 0.75, 1.22, 0.02);
    handle.rotation.z = 0;
  }

  function addAccessory(item) {
    var material = new THREE.MeshStandardMaterial({ color:item.color || '#C5A56A', metalness:.68, roughness:.27 });
    var necklace = mesh(new THREE.TorusGeometry(0.23, 0.018, 10, 36), material, clothes, 0, 2.23, 0.24);
    necklace.rotation.x = 1.12;
    mesh(new THREE.SphereGeometry(0.055, 16, 12), material, clothes, 0, 2.08, 0.34);
  }

  function clearClothes() {
    while (clothes.children.length) {
      var child = clothes.children.pop();
      child.traverse(function(obj){
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
    }
  }

  window.setLook = function(nextLook) {
    look = Array.isArray(nextLook) ? nextLook : [];
    clearClothes();
    var hasDress = false;
    look.forEach(function(item){
      if (item.category === 'dress') hasDress = true;
    });
    look.forEach(function(item){
      if (item.category === 'top') addTop(item, false);
      if (item.category === 'bottom') {
        if (/etek|skirt/i.test(item.name)) addSkirt(item, false); else addPants(item);
      }
      if (item.category === 'dress') addDress(item);
      if (item.category === 'outerwear') addTop(item, true);
      if (item.category === 'shoes') addShoes(item);
      if (item.category === 'bag') addBag(item);
      if (item.category === 'accessory') addAccessory(item);
    });
  };

  window.setAvatar = function(color) {
    avatarColor = color;
    skin.color.set(color);
    skinLight.color.set(color);
  };

  window.resetView = function(){ targetRotation = 0; };

  var targetRotation = 0;
  var dragging = false;
  var previousX = 0;
  var moved = false;
  var canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', function(e){ dragging = true; moved = true; previousX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function(e){
    if (!dragging) return;
    var delta = e.clientX - previousX;
    targetRotation += delta * 0.012;
    previousX = e.clientX;
  });
  canvas.addEventListener('pointerup', function(){ dragging = false; });
  canvas.addEventListener('pointercancel', function(){ dragging = false; });

  function resize(){
    var w = window.innerWidth;
    var h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  window.setLook(look);

  function receive(event){
    try {
      var data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data.type === 'look') window.setLook(data.look);
      if (data.type === 'avatar') window.setAvatar(data.color);
      if (data.type === 'reset') window.resetView();
    } catch(e) {}
  }
  window.addEventListener('message', receive);
  document.addEventListener('message', receive);

  function animate(){
    requestAnimationFrame(animate);
    if (!dragging && !moved) targetRotation += 0.0018;
    avatar.rotation.y += (targetRotation - avatar.rotation.y) * 0.09;
    renderer.render(scene, camera);
  }
  animate();
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}));
})();
</script>
</body>
</html>`;
}