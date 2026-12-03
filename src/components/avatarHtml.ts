import type { AvatarGender, LookItem } from '../types';

type AvatarModels = Record<AvatarGender, string>;

export function buildAvatarHtml(
  threeSource: string,
  models: AvatarModels,
  initialLook: LookItem[],
  avatarColor: string,
  initialGender: AvatarGender = 'female',
) {
  const safeLook = JSON.stringify(initialLook).replace(/</g, '\\u003c');
  const safeColor = JSON.stringify(avatarColor);
  const safeGender = JSON.stringify(initialGender);
  const safeModels = JSON.stringify(models);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html,body,#stage{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;touch-action:none}
  canvas{display:block;width:100%;height:100%}
  #hint{position:fixed;bottom:10px;left:0;right:0;text-align:center;color:#9b858e;font:500 11px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;pointer-events:none;letter-spacing:.2px}
  #loading{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#a58d96;font:500 12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;pointer-events:none}
</style>
</head>
<body>
<div id="stage"></div>
<div id="loading">Avatar hazırlanıyor…</div>
<div id="hint">Döndürmek için sürükle</div>
<script>${threeSource}</script>
<script>
(function(){
  var look = ${safeLook};
  var avatarColor = ${safeColor};
  var avatarGender = ${safeGender};
  var modelData = ${safeModels};

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(0, 0.96, 4.15);
  camera.lookAt(0, 0.9, 0);

  var renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, powerPreference:'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('stage').appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xfff9f5, 0xb9a6ae, 2.35));
  var key = new THREE.DirectionalLight(0xffffff, 2.8);
  key.position.set(2.8, 5.2, 4);
  key.castShadow = true;
  key.shadow.mapSize.width = 1024;
  key.shadow.mapSize.height = 1024;
  key.shadow.camera.left = -2;
  key.shadow.camera.right = 2;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -1;
  key.shadow.bias = -0.0004;
  scene.add(key);
  var fill = new THREE.DirectionalLight(0xffe7ee, 1.05);
  fill.position.set(-3, 2.2, 2.5);
  scene.add(fill);
  var rim = new THREE.DirectionalLight(0xf0ccd8, 1.25);
  rim.position.set(-2.5, 3.5, -3);
  scene.add(rim);

  var floor = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 40),
    new THREE.MeshStandardMaterial({ color:0xe5d7dc, transparent:true, opacity:0.28, roughness:1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.015;
  floor.receiveShadow = true;
  scene.add(floor);

  var avatar = new THREE.Group();
  scene.add(avatar);
  var modelRoot = new THREE.Group();
  avatar.add(modelRoot);
  var clothes = new THREE.Group();
  avatar.add(clothes);

  var textureCache = {};
  var models = { female:null, male:null };
  var currentModel = null;
  var modelLoading = {};
  var clothesGeneration = 0;
  var bodyGeometries = { female:null, male:null };

  function markShadows(root) {
    root.traverse(function(obj){
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material.envMapIntensity = 0.55;
          if (obj.material.normalScale) obj.material.normalScale.set(0.8, 0.8);
        }
      }
    });
  }

  function cacheBodyGeometry(gender, root) {
    var fallback = null;
    root.traverse(function(obj){
      if (!obj.isMesh || !obj.geometry) return;
      if (!fallback) fallback = obj.geometry;
      if (/Mannequin/i.test(obj.name)) bodyGeometries[gender] = obj.geometry;
    });
    if (!bodyGeometries[gender]) bodyGeometries[gender] = fallback;
  }

  function prepareModel(root) {
    root.traverse(function(obj){
      if (!obj.isMesh || !obj.material) return;
      var materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach(function(material){
        material.color = new THREE.Color(0xd8c9c3);
        material.roughness = 0.62;
        material.metalness = 0.02;
      });
    });
  }

  function decodeModel(gender, callback) {
    if (models[gender]) { callback(models[gender]); return; }
    if (modelLoading[gender]) { modelLoading[gender].push(callback); return; }
    modelLoading[gender] = [callback];
    try {
      var binary = atob(modelData[gender]);
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      var loader = new THREE.GLTFLoader();
      loader.parse(bytes.buffer, '', function(gltf){
        var root = gltf.scene;
        prepareModel(root);
        markShadows(root);
        // Tüm modeller aynı sahnede: ayak tabanı y=0, gövde merkezi x/z=0.
        root.position.set(0, 0.008, 0);
        cacheBodyGeometry(gender, root);
        models[gender] = root;
        var waiting = modelLoading[gender] || [];
        modelLoading[gender] = null;
        waiting.forEach(function(fn){ fn(root); });
      }, function(){
        var waiting = modelLoading[gender] || [];
        modelLoading[gender] = null;
        waiting.forEach(function(fn){ fn(null); });
      });
    } catch (error) {
      var waiting = modelLoading[gender] || [];
      modelLoading[gender] = null;
      waiting.forEach(function(fn){ fn(null); });
    }
  }

  function showModel(gender) {
    decodeModel(gender, function(root){
      if (!root || gender !== avatarGender) return;
      if (currentModel) modelRoot.remove(currentModel);
      currentModel = root;
      modelRoot.add(root);
      applyLook();
      var loading = document.getElementById('loading');
      if (loading) loading.style.display = 'none';
    });
  }

  function loadTexture(url, callback) {
    if (!url) { callback(null); return; }
    if (textureCache[url]) { callback(textureCache[url]); return; }
    var loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(url, function(texture){
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      textureCache[url] = texture;
      callback(texture);
    }, undefined, function(){ callback(null); });
  }

  function sampleColor(texture, fallback, callback) {
    if (!texture || !texture.image) { callback(fallback || '#C8A2A0'); return; }
    try {
      var canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      var ctx = canvas.getContext('2d', { willReadFrequently:true });
      ctx.drawImage(texture.image, 0, 0, 48, 48);
      var pixels = ctx.getImageData(0, 0, 48, 48).data;
      var r = 0, g = 0, b = 0, count = 0;
      for (var i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 150) continue;
        var max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
        var min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
        var weight = 1 + (max - min) / 90;
        r += pixels[i] * weight;
        g += pixels[i + 1] * weight;
        b += pixels[i + 2] * weight;
        count += weight;
      }
      if (!count) { callback(fallback || '#C8A2A0'); return; }
      var color = new THREE.Color(r / count / 255, g / count / 255, b / count / 255);
      callback('#' + color.getHexString());
    } catch (error) {
      callback(fallback || '#C8A2A0');
    }
  }

  function materialFor(texture, color, options) {
    var opts = options || {};
    var material = new THREE.MeshStandardMaterial({
      color: texture ? 0xffffff : color,
      map: texture || null,
      roughness: opts.roughness == null ? 0.86 : opts.roughness,
      metalness: opts.metalness || 0,
      side: THREE.DoubleSide,
      alphaTest: texture ? 0.08 : 0,
      transparent: false,
    });
    return material;
  }

  function clearClothes() {
    clothesGeneration += 1;
    while (clothes.children.length) {
      var child = clothes.children.pop();
      child.traverse(function(obj){
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          var materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          materials.forEach(function(material){
            if (material.map && material.map.userData && material.map.userData.wardropClone) material.map.dispose();
            material.dispose();
          });
        }
      });
    }
  }

  function garmentBase(item) {
    return item.color || '#C8A2A0';
  }

  function modelHeight() {
    return avatarGender === 'female' ? 1.765 : 1.86;
  }

  function bodyGeometryForCurrent() {
    return bodyGeometries[avatarGender] || null;
  }

  // Gömleğin fotoğrafını yalnızca ön gövdeye uygular; yanlara doğru yumuşatıp
  // arka yüzde aynı kumaş rengine bağlar. Böylece 360° tek parça kumaş elde edilir.
  function wrapTexture(texture, color, crop) {
    if (!texture || !texture.image || !texture.image.width || !texture.image.height) return null;
    try {
      var image = texture.image;
      var canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      var layer = document.createElement('canvas');
      layer.width = canvas.width;
      layer.height = canvas.height;
      var layerCtx = layer.getContext('2d');
      var sx = (crop ? crop.x : 0) * image.width;
      var sy = (crop ? crop.y : 0) * image.height;
      var sw = (crop ? crop.width : 1) * image.width;
      var sh = (crop ? crop.height : 1) * image.height;
      var regionX = canvas.width * 0.24;
      var regionW = canvas.width * 0.52;
      var scale = Math.min(regionW / sw, canvas.height / sh);
      var drawW = sw * scale;
      var drawH = sh * scale;
      layerCtx.drawImage(
        image,
        sx, sy, sw, sh,
        regionX + (regionW - drawW) / 2,
        (canvas.height - drawH) / 2,
        drawW,
        drawH
      );

      var mask = layerCtx.createLinearGradient(0, 0, canvas.width, 0);
      mask.addColorStop(0, 'rgba(0,0,0,0)');
      mask.addColorStop(0.22, 'rgba(0,0,0,0)');
      mask.addColorStop(0.30, 'rgba(0,0,0,1)');
      mask.addColorStop(0.70, 'rgba(0,0,0,1)');
      mask.addColorStop(0.78, 'rgba(0,0,0,0)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      layerCtx.globalCompositeOperation = 'destination-in';
      layerCtx.fillStyle = mask;
      layerCtx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(layer, 0, 0);

      var wrapped = new THREE.CanvasTexture(canvas);
      wrapped.colorSpace = THREE.SRGBColorSpace;
      wrapped.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      wrapped.userData.wardropClone = true;
      return wrapped;
    } catch (error) {
      return null;
    }
  }

  // Mankenin gerçek gövde üçgenlerinden kıyafet yüzeyi üretir. Bu sayede
  // kumaş, gövdenin içine girmez ve önünde/arkasında ayrı karton parçalar oluşmaz.
  function extractGarment(kind, options) {
    var source = bodyGeometryForCurrent();
    if (!source || !source.attributes.position || !source.attributes.normal) return null;
    var opts = options || {};
    var H = modelHeight();
    var side = opts.side || 0;
    var minY = 0;
    var maxY = H;
    var offset = 0.01;
    if (kind === 'top') {
      minY = H * 0.545;
      maxY = H * 0.835;
      offset = opts.layer ? 0.019 : 0.013;
    } else if (kind === 'pants') {
      minY = H * 0.04;
      maxY = H * 0.47;
      offset = 0.01;
    } else if (kind === 'shoes') {
      minY = 0;
      maxY = H * 0.075;
      offset = 0.006;
    }

    var position = source.attributes.position;
    var normal = source.attributes.normal;
    var index = source.index;
    var count = index ? index.count : position.count;
    var positions = [];
    var normals = [];
    var uvs = [];
    var sleeveY = H * (opts.layer ? 0.48 : 0.66);
    var twoPi = Math.PI * 2;

    function inside(c) {
      if (kind === 'top') {
        if (c.y < minY || c.y > maxY) return false;
        var t = Math.max(0, Math.min(1, (c.y - minY) / (maxY - minY)));
        var rx = H * (0.14 - 0.02 * t);
        var rz = H * 0.078;
        var torso = (c.x * c.x) / (rx * rx) + (c.z * c.z) / (rz * rz) < 1.05;
        var sleeve = Math.abs(c.x) > rx * 0.72 && Math.abs(c.x) < H * 0.18 && Math.abs(c.z) < H * 0.11 && c.y > sleeveY;
        return torso || sleeve;
      }
      if (kind === 'pants') {
        if (c.y < minY || c.y > maxY) return false;
        if (side && c.x * side <= 0) return false;
        return Math.abs(c.x) < H * 0.14 && Math.abs(c.z) < H * 0.11;
      }
      if (kind === 'shoes') {
        return c.y < maxY && Math.abs(c.x) < H * 0.16;
      }
      return false;
    }

    for (var i = 0; i < count; i += 3) {
      var ids = [0, 1, 2].map(function(k){ return index ? index.getX(i + k) : i + k; });
      var vertices = ids.map(function(j){ return new THREE.Vector3().fromBufferAttribute(position, j); });
      var center = vertices[0].clone().add(vertices[1]).add(vertices[2]).divideScalar(3);
      if (!inside(center)) continue;
      for (var k = 0; k < 3; k += 1) {
        var vertex = vertices[k];
        var n = new THREE.Vector3().fromBufferAttribute(normal, ids[k]);
        var out = vertex.clone().addScaledVector(n, offset);
        var u;
        if (kind === 'pants') {
          var legCenter = side * H * (avatarGender === 'female' ? 0.04 : 0.09);
          u = 0.5 + Math.atan2(vertex.x - legCenter, vertex.z) / twoPi;
        } else {
          u = 0.5 + Math.atan2(vertex.x, vertex.z) / twoPi;
        }
        if (u < 0) u += 1;
        if (u > 1) u -= 1;
        positions.push(out.x, out.y, out.z);
        normals.push(n.x, n.y, n.z);
        uvs.push(u, (out.y - minY) / Math.max(0.001, maxY - minY));
      }
    }
    if (!positions.length) return null;
    var geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeBoundingSphere();
    return geometry;
  }

  function fabricMaterial(texture, color) {
    if (texture) {
      return new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.9,
        metalness: 0,
        side: THREE.DoubleSide,
      });
    }
    return materialFor(null, color, { roughness: 0.9 });
  }

  function addTop(item, texture, color, layer) {
    var geometry = extractGarment('top', { layer: layer });
    if (!geometry) return;
    var mesh = new THREE.Mesh(geometry, fabricMaterial(wrapTexture(texture, color), color));
    mesh.position.y = 0.008;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    clothes.add(mesh);
  }

  function addPants(item, texture, color) {
    var H = modelHeight();
    var hip = new THREE.Mesh(
      new THREE.CylinderGeometry(H * 0.145, H * 0.13, H * 0.15, 48, 1, true),
      materialFor(null, color, { roughness: 0.92 })
    );
    hip.position.y = H * 0.5;
    hip.scale.z = 0.72;
    hip.castShadow = true;
    hip.receiveShadow = true;
    clothes.add(hip);

    [-1, 1].forEach(function(side){
      var geometry = extractGarment('pants', { side: side });
      if (!geometry) return;
      var crop = { x: side < 0 ? 0 : 0.5, y: 0, width: 0.5, height: 1 };
      var wrapped = wrapTexture(texture, color, crop);
      var leg = new THREE.Mesh(geometry, fabricMaterial(wrapped, color));
      leg.position.y = 0.008;
      leg.castShadow = true;
      leg.receiveShadow = true;
      clothes.add(leg);
    });
  }

  function addSkirt(item, texture, color, long) {
    var H = modelHeight();
    var top = H * 0.56;
    var bottom = H * (long ? 0.17 : 0.30);
    var height = top - bottom;
    var geometry = new THREE.CylinderGeometry(
      H * 0.145,
      H * (long ? 0.21 : 0.19),
      height,
      64,
      1,
      true,
      Math.PI,
      Math.PI * 2
    );
    var mesh = new THREE.Mesh(geometry, fabricMaterial(wrapTexture(texture, color), color));
    mesh.position.y = (top + bottom) / 2;
    mesh.scale.z = 0.74;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    clothes.add(mesh);
  }

  function addDress(item, texture, color) {
    addTop(item, texture, color, false);
    addSkirt({ category: 'bottom', color: item.color }, null, color, true);
  }

  function addShoes(item, texture, color) {
    var geometry = extractGarment('shoes', {});
    if (geometry) {
      var mesh = new THREE.Mesh(geometry, materialFor(null, color, { roughness: 0.72 }));
      mesh.position.y = 0.008;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      clothes.add(mesh);
      return;
    }
    var H = modelHeight();
    [-1, 1].forEach(function(side){
      var shoe = new THREE.Mesh(
        new THREE.SphereGeometry(H * 0.06, 24, 18),
        materialFor(null, color, { roughness: 0.72 })
      );
      shoe.position.set(side * H * 0.04, H * 0.035, H * 0.01);
      shoe.scale.set(0.82, 0.56, 1.42);
      clothes.add(shoe);
    });
  }

  function addBag(item, texture, color) {
    var bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.28, 0.11),
      materialFor(null, color, { roughness: 0.7 })
    );
    bag.position.set(0.39, 0.88, 0.03);
    bag.rotation.z = -0.08;
    bag.castShadow = true;
    clothes.add(bag);
    var handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.015, 8, 28, Math.PI),
      materialFor(null, color, { roughness: 0.7 })
    );
    handle.position.set(0.39, 1.06, 0.03);
    clothes.add(handle);
  }

  function addAccessory(item) {
    var color = item.color || '#C5A56A';
    var material = new THREE.MeshStandardMaterial({ color: color, metalness: 0.68, roughness: 0.27 });
    var necklace = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.009, 10, 40), material);
    necklace.position.set(0, 1.43, 0.1);
    necklace.rotation.x = 1.12;
    necklace.scale.z = 0.75;
    clothes.add(necklace);
    var pendant = new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 12), material);
    pendant.position.set(0, 1.34, 0.16);
    clothes.add(pendant);
  }

  function applyLook() {
    clearClothes();
    var generation = clothesGeneration;
    look.forEach(function(item){
      if (item.category === 'accessory') { addAccessory(item); return; }
      loadTexture(item.image_processed === false ? null : item.image_url, function(texture){
        if (generation !== clothesGeneration) return;
        sampleColor(texture, garmentBase(item), function(color){
          if (generation !== clothesGeneration) return;
          if (item.category === 'top') addTop(item, texture, color, false);
          if (item.category === 'outerwear') addTop(item, texture, color, true);
          if (item.category === 'bottom') {
            if (/etek|skirt/i.test(item.name)) addSkirt(item, texture, color, false);
            else addPants(item, texture, color);
          }
          if (item.category === 'dress') addDress(item, texture, color);
          if (item.category === 'shoes') addShoes(item, texture, color);
          if (item.category === 'bag') addBag(item, texture, color);
        });
      });
    });
  }

  window.setLook = function(nextLook) {
    look = Array.isArray(nextLook) ? nextLook : [];
    if (currentModel) applyLook();
  };

  window.setAvatar = function(color) {
    avatarColor = color;
  };

  window.setGender = function(gender) {
    if (gender !== 'female' && gender !== 'male') return;
    if (gender === avatarGender && currentModel) return;
    avatarGender = gender;
    showModel(gender);
  };

  window.resetView = function(){ targetRotation = 0; };

  var targetRotation = 0;
  var dragging = false;
  var previousX = 0;
  var resumeAutoAt = 0;
  var canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', function(e){
    dragging = true;
    previousX = e.clientX;
    resumeAutoAt = Date.now() + 4000;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function(e){
    if (!dragging) return;
    var delta = e.clientX - previousX;
    targetRotation += delta * 0.012;
    previousX = e.clientX;
    resumeAutoAt = Date.now() + 4000;
  });
  canvas.addEventListener('pointerup', function(){ dragging = false; resumeAutoAt = Date.now() + 3500; });
  canvas.addEventListener('pointercancel', function(){ dragging = false; resumeAutoAt = Date.now() + 3500; });

  function resize(){
    var w = window.innerWidth;
    var h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  showModel(avatarGender);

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
    if (!dragging && Date.now() > resumeAutoAt) targetRotation += 0.0016;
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