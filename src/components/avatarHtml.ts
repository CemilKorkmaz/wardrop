import type { AvatarGender, LookItem } from '../types';

export function buildAvatarHtml(threeSource: string, initialLook: LookItem[], avatarColor: string, initialGender: AvatarGender = 'female') {
  const safeLook = JSON.stringify(initialLook).replace(/</g, '\\u003c');
  const safeColor = JSON.stringify(avatarColor);
  const safeGender = JSON.stringify(initialGender);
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
  var avatarGender = ${safeGender};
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

  var underMaterial = new THREE.MeshStandardMaterial({ color:0xd8c8c2, roughness:0.94 });
  var lipMaterial = new THREE.MeshStandardMaterial({ color:0x9f5260, roughness:0.72 });
  var eyeWhite = new THREE.MeshStandardMaterial({ color:0xfffcf8, roughness:0.5 });
  var irisMaterial = new THREE.MeshStandardMaterial({ color:0x4a342e, roughness:0.5 });

  function clearGroup(group) {
    while (group.children.length) {
      var child = group.children[0];
      group.remove(child);
      child.traverse(function(obj){ if (obj.geometry) obj.geometry.dispose(); });
    }
  }

  function buildBody(gender) {
    clearGroup(body);
    var female = gender !== 'male';
    var shoulder = female ? 0.43 : 0.53;
    var hip = female ? 0.43 : 0.37;
    var waist = female ? 0.29 : 0.34;
    var chest = female ? 0.38 : 0.45;

    var torsoPoints = [
      new THREE.Vector2(hip * 0.88, 0.86),
      new THREE.Vector2(hip, 1.02),
      new THREE.Vector2(waist, 1.34),
      new THREE.Vector2(chest, 1.72),
      new THREE.Vector2(shoulder, 2.02),
      new THREE.Vector2(0.15, 2.16)
    ];
    var torso = mesh(new THREE.LatheGeometry(torsoPoints, 40), skinLight, body, 0, 0, 0);
    torso.scale.z = 0.64;
    capsule(0.125, 0.2, skin, body, 0, 2.2, 0);

    var head = mesh(new THREE.SphereGeometry(0.39, 32, 24), skin, body, 0, 2.7, 0);
    head.scale.set(0.88, 1.08, 0.9);
    var jaw = mesh(new THREE.SphereGeometry(0.31, 28, 20), skin, body, 0, 2.55, 0.035);
    jaw.scale.set(0.86, 0.8, 0.84);

    var underTopPoints = [
      new THREE.Vector2(waist + 0.015, 1.3),
      new THREE.Vector2(chest + 0.018, 1.7),
      new THREE.Vector2(chest + 0.02, female ? 1.93 : 2.04)
    ];
    var underTop = mesh(new THREE.LatheGeometry(underTopPoints, 36), underMaterial, body, 0, 0, 0);
    underTop.scale.z = 0.67;
    var shortsPoints = [
      new THREE.Vector2(hip * 0.86, 0.7),
      new THREE.Vector2(hip * 0.95, 0.9),
      new THREE.Vector2(hip + 0.02, 1.06)
    ];
    var shorts = mesh(new THREE.LatheGeometry(shortsPoints, 36), underMaterial, body, 0, 0, 0);
    shorts.scale.z = 0.68;

    [-1,1].forEach(function(side){
      var legX = side * (female ? 0.21 : 0.19);
      var thigh = capsule(female ? 0.165 : 0.175, 0.48, skin, body, legX, 0.63, 0);
      thigh.scale.z = 0.9;
      var calf = capsule(female ? 0.115 : 0.125, 0.43, skin, body, legX, 0, 0);
      calf.scale.z = 0.88;
      var foot = mesh(new THREE.SphereGeometry(0.16, 20, 14), skin, body, legX, -0.53, 0.09);
      foot.scale.set(0.86, 0.5, 1.35);

      var upper = capsule(female ? 0.075 : 0.09, 0.43, skin, body, side * (shoulder + 0.07), 1.72, 0);
      upper.rotation.z = side * -0.16;
      var fore = capsule(female ? 0.062 : 0.075, 0.4, skin, body, side * (shoulder + 0.16), 1.25, 0);
      fore.rotation.z = side * -0.1;
      var hand = mesh(new THREE.SphereGeometry(0.095, 18, 14), skin, body, side * (shoulder + 0.2), 0.94, 0.01);
      hand.scale.set(0.78, 1.12, 0.7);

      var ear = mesh(new THREE.SphereGeometry(0.065, 16, 12), skin, body, side * 0.35, 2.7, 0);
      ear.scale.set(0.65, 1, 0.7);
      var eye = mesh(new THREE.SphereGeometry(0.052, 18, 14), eyeWhite, body, side * 0.125, 2.75, 0.345);
      eye.scale.set(1, 0.72, 0.45);
      var iris = mesh(new THREE.SphereGeometry(0.024, 16, 12), irisMaterial, body, side * 0.125, 2.75, 0.378);
      iris.scale.set(1, 1, 0.45);
      var pupil = mesh(new THREE.SphereGeometry(0.011, 12, 10), dark, body, side * 0.125, 2.75, 0.392);
      pupil.scale.set(1, 1, 0.4);
      var brow = capsule(0.008, 0.085, hair, body, side * 0.125, 2.845, 0.34);
      brow.rotation.z = Math.PI / 2 + side * 0.08;
    });

    var nose = mesh(new THREE.SphereGeometry(0.034, 16, 12), skinLight, body, 0, 2.65, 0.385);
    nose.scale.set(0.72, 1.05, 0.8);
    var smile = mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 24, Math.PI), lipMaterial, body, 0, 2.55, 0.366);
    smile.rotation.z = Math.PI;

    var hairCap = mesh(new THREE.SphereGeometry(0.405, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, body, 0, 2.79, -0.015);
    hairCap.scale.set(0.92, 1.06, 0.93);
    if (female) {
      var backHair = mesh(new THREE.SphereGeometry(0.38, 28, 20), hair, body, 0, 2.55, -0.2);
      backHair.scale.set(0.94, 1.3, 0.72);
      [-1,1].forEach(function(side){
        var lock = capsule(0.115, 0.52, hair, body, side * 0.29, 2.25, -0.12);
        lock.rotation.z = side * 0.05;
      });
      var bun = mesh(new THREE.SphereGeometry(0.17, 22, 16), hair, body, 0, 2.96, -0.32);
      bun.scale.set(1, 0.9, 0.85);
    } else {
      var back = mesh(new THREE.SphereGeometry(0.37, 28, 18), hair, body, 0, 2.72, -0.1);
      back.scale.set(0.93, 1, 0.78);
      var quiff = mesh(new THREE.SphereGeometry(0.18, 20, 14), hair, body, 0, 3.04, 0.08);
      quiff.scale.set(1.1, 0.55, 0.85);
    }
  }
  buildBody(avatarGender);

  function garmentMaterial(item) {
    return new THREE.MeshStandardMaterial({
      color: item.color || '#C8A2A0',
      roughness: 0.84,
      metalness: 0.01
    });
  }

  var clothesGeneration = 0;
  function addGarmentImage(item, maxWidth, maxHeight, x, y, z) {
    if (!item.image_url || item.image_processed === false) return;
    var generation = clothesGeneration;
    var material = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.025,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    plane.position.set(x, y, z);
    plane.renderOrder = 5;
    clothes.add(plane);
    var loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(item.image_url, function(texture){
      if (generation !== clothesGeneration) return;
      texture.colorSpace = THREE.SRGBColorSpace;
      var imageWidth = (texture.image && texture.image.width) || 1;
      var imageHeight = (texture.image && texture.image.height) || 1;
      var aspect = imageWidth / imageHeight;
      var width = maxWidth;
      var height = width / aspect;
      if (height > maxHeight) {
        height = maxHeight;
        width = height * aspect;
      }
      plane.scale.set(width, height, 1);
      material.map = texture;
      material.needsUpdate = true;
    }, undefined, function(){
      if (generation !== clothesGeneration) return;
      clothes.remove(plane);
      plane.geometry.dispose();
      material.dispose();
    });
  }

  function addTop(item, layer, skipImage) {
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
    if (!skipImage) addGarmentImage(item, layer ? 1.12 : 1.04, layer ? 1.3 : 1.16, 0, 1.72, layer ? 0.4 : 0.36);
  }

  function addPants(item) {
    var material = garmentMaterial(item);
    [-1,1].forEach(function(side){
      var leg = capsule(0.185, 0.99, material, clothes, side * 0.22, 0.34, 0);
      leg.scale.set(1, 1, 0.94);
    });
    var waist = mesh(new THREE.CylinderGeometry(0.43, 0.45, 0.26, 28), material, clothes, 0, 1.08, 0);
    waist.scale.z = 0.68;
    addGarmentImage(item, 0.98, 1.5, 0, 0.32, 0.34);
  }

  function addSkirt(item, long, skipImage) {
    var material = garmentMaterial(item);
    var skirt = mesh(new THREE.CylinderGeometry(0.43, long ? 0.69 : 0.62, long ? 1.2 : 0.78, 32, 1, false), material, clothes, 0, long ? 0.78 : 1.0, 0);
    skirt.scale.z = 0.76;
    if (!skipImage) addGarmentImage(item, long ? 1.35 : 1.2, long ? 1.35 : 0.9, 0, long ? 0.72 : 0.98, long ? 0.55 : 0.46);
  }

  function addDress(item) {
    addTop(item, false, true);
    addSkirt(item, true, true);
    addGarmentImage(item, 1.1, 2.05, 0, 1.15, 0.56);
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
    addGarmentImage(item, 0.72, 0.38, 0, -0.5, 0.42);
  }

  function addBag(item) {
    var material = garmentMaterial(item);
    var bag = mesh(new THREE.BoxGeometry(0.48, 0.46, 0.2), material, clothes, 0.75, 0.95, 0.02);
    bag.rotation.z = -0.08;
    var handle = mesh(new THREE.TorusGeometry(0.18, 0.027, 10, 24, Math.PI), material, clothes, 0.75, 1.22, 0.02);
    handle.rotation.z = 0;
    addGarmentImage(item, 0.43, 0.38, 0.75, 0.95, 0.13);
  }

  function addAccessory(item) {
    var material = new THREE.MeshStandardMaterial({ color:item.color || '#C5A56A', metalness:.68, roughness:.27 });
    var necklace = mesh(new THREE.TorusGeometry(0.23, 0.018, 10, 36), material, clothes, 0, 2.23, 0.24);
    necklace.rotation.x = 1.12;
    mesh(new THREE.SphereGeometry(0.055, 16, 12), material, clothes, 0, 2.08, 0.34);
  }

  function clearClothes() {
    clothesGeneration += 1;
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

  window.setGender = function(gender) {
    if (gender !== 'female' && gender !== 'male') return;
    avatarGender = gender;
    buildBody(gender);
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
      if (data.type === 'gender') window.setGender(data.gender);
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