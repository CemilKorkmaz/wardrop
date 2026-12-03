import type { AvatarGender, AvatarModel, LookItem } from '../types';

type AvatarModels = Record<AvatarModel, string>;

export function buildAvatarHtml(
  threeSource: string,
  models: AvatarModels,
  initialLook: LookItem[],
  avatarColor: string,
  initialGender: AvatarGender = 'female',
  initialModel: AvatarModel = initialGender,
) {
  const safeLook = JSON.stringify(initialLook).replace(/</g, '\\u003c');
  const safeColor = JSON.stringify(avatarColor);
  const safeGender = JSON.stringify(initialGender);
  const safeModel = JSON.stringify(initialModel);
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
  var avatarModel = ${safeModel};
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
  var underlayers = new THREE.Group();
  avatar.add(underlayers);

  var textureCache = {};
  var models = { female:null, male:null };
  var currentModel = null;
  var modelLoading = {};
  var clothesGeneration = 0;
  var defaultParts = { top:[], bottom:[], shoes:[] };
  var underTop = null;
  var underBottom = null;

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

  function collectDefaultParts(root) {
    defaultParts = { top:[], bottom:[], shoes:[] };
    root.traverse(function(obj){
      if (!obj.isMesh) return;
      if (obj.name === 'Wolf3D_Outfit_Top') defaultParts.top.push(obj);
      if (obj.name === 'Wolf3D_Outfit_Bottom') defaultParts.bottom.push(obj);
      if (obj.name === 'Wolf3D_Outfit_Footwear') defaultParts.shoes.push(obj);
    });
  }

  function prepareMannequin(root) {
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

  function decodeModel(model, callback) {
    if (models[model]) { callback(models[model]); return; }
    if (modelLoading[model]) { modelLoading[model].push(callback); return; }
    modelLoading[model] = [callback];
    try {
      var binary = atob(modelData[model]);
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      var loader = new THREE.GLTFLoader();
      loader.parse(bytes.buffer, '', function(gltf){
        var root = gltf.scene;
        if (model === 'mannequin') prepareMannequin(root);
        markShadows(root);
        // Tüm modeller aynı sahnede: ayak tabanı y=0, gövde merkezi x/z=0.
        root.position.set(0, 0.008, 0);
        models[model] = root;
        collectDefaultParts(root);
        var waiting = modelLoading[model] || [];
        modelLoading[model] = null;
        waiting.forEach(function(fn){ fn(root); });
      }, function(){
        var waiting = modelLoading[model] || [];
        modelLoading[model] = null;
        waiting.forEach(function(fn){ fn(null); });
      });
    } catch (error) {
      var waiting = modelLoading[model] || [];
      modelLoading[model] = null;
      waiting.forEach(function(fn){ fn(null); });
    }
  }

  function showModel(model) {
    decodeModel(model, function(root){
      if (!root || model !== avatarModel) return;
      if (currentModel) modelRoot.remove(currentModel);
      currentModel = root;
      modelRoot.add(root);
      collectDefaultParts(root);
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

  function curvedPanel(parent, options) {
    var arc = options.arc == null ? Math.PI * 0.74 : options.arc;
    var top = options.radiusTop;
    var bottom = options.radiusBottom;
    var height = options.height;
    var zScale = options.zScale == null ? 0.68 : options.zScale;
    var frontMaterial = options.frontMaterial;
    var backMaterial = options.backMaterial;
    var group = new THREE.Group();
    group.position.set(options.x || 0, options.y || 0, options.z || 0);

    var front = new THREE.Mesh(
      new THREE.CylinderGeometry(top, bottom, height, 40, 1, true, -arc / 2, arc),
      frontMaterial
    );
    front.scale.z = zScale;
    front.castShadow = true;
    front.receiveShadow = true;
    group.add(front);

    var backArc = Math.PI * 2 - arc;
    var back = new THREE.Mesh(
      new THREE.CylinderGeometry(top, bottom, height, 28, 1, true, arc / 2, backArc),
      backMaterial
    );
    back.scale.z = zScale;
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);
    parent.add(group);
    return group;
  }

  function ring(parent, radius, tube, color, x, y, z, zScale) {
    var band = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 10, 48),
      new THREE.MeshStandardMaterial({ color:color, roughness:0.9 })
    );
    band.position.set(x, y, z);
    band.rotation.x = Math.PI / 2;
    band.scale.z = zScale || 0.7;
    band.castShadow = true;
    parent.add(band);
    return band;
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
    underlayers.visible = false;
  }

  function buildUnderlayers() {
    if (underTop) return;
    var fabric = new THREE.MeshStandardMaterial({ color:0xd8c7c1, roughness:0.96 });
    underTop = new THREE.Group();
    var top = new THREE.Mesh(new THREE.CylinderGeometry(0.213, 0.169, 0.42, 32, 1, true), fabric);
    top.position.y = 1.2;
    top.scale.z = 0.69;
    top.castShadow = true;
    underTop.add(top);
    underlayers.add(underTop);

    underBottom = new THREE.Group();
    var shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.2, 0.18, 32, 1, true), fabric.clone());
    shorts.position.y = 0.96;
    shorts.scale.z = 0.7;
    shorts.castShadow = true;
    underBottom.add(shorts);
    [-1, 1].forEach(function(side){
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.089, 0.19, 24, 1, true), fabric.clone());
      leg.position.set(side * 0.102, 0.84, 0);
      leg.scale.z = 0.82;
      leg.castShadow = true;
      underBottom.add(leg);
    });
    underlayers.add(underBottom);
  }

  function setUnderlayers(topHidden, bottomHidden) {
    // Mankenin gövdesi zaten nötr ve kapalı; insan avatarındaki iç giyim katmanına gerek yok.
    if (avatarModel === 'mannequin') {
      underlayers.visible = false;
      return;
    }
    buildUnderlayers();
    underlayers.visible = true;
    if (underTop) underTop.visible = topHidden;
    if (underBottom) underBottom.visible = bottomHidden;
  }

  function garmentBase(item) {
    return item.color || '#C8A2A0';
  }

  function isMannequin() {
    return avatarModel === 'mannequin';
  }

  function fit() {
    if (isMannequin()) {
      return {
        topRadius: 0.205, bottomRadius: 0.235, topHeight: 0.48, topY: 1.21,
        layerTopRadius: 0.225, layerBottomRadius: 0.25, layerTopHeight: 0.55, layerTopY: 1.2,
        sleeveRadius: 0.066, sleeveLength: 0.16, sleeveX: 0.215, sleeveY: 1.32, sleeveTilt: 0.12,
        layerSleeveRadius: 0.076, layerSleeveLength: 0.32, layerSleeveX: 0.225, layerSleeveY: 1.17,
        pantsX: 0.064, pantsTop: 0.106, pantsBottom: 0.056, pantsHeight: 0.85, pantsY: 0.5,
        waistRadius: 0.19, waistY: 0.96,
        skirtTop: 0.22, skirtBottom: 0.29, longSkirtBottom: 0.30,
        shoeX: 0.057, shoeY: 0.06, shoeZ: 0.012,
        neckRadius: 0.07, neckY: 1.47,
        shoeScale: [0.62, 0.48, 1.25],
      };
    }
    return {
      topRadius: 0.231, bottomRadius: 0.185, topHeight: 0.5, topY: 1.205,
      layerTopRadius: 0.244, layerBottomRadius: 0.201, layerTopHeight: 0.54, layerTopY: 1.215,
      sleeveRadius: 0.07, sleeveLength: 0.16, sleeveX: 0.205, sleeveY: 1.33, sleeveTilt: 0.6,
      layerSleeveRadius: 0.077, layerSleeveLength: 0.4, layerSleeveX: 0.265, layerSleeveY: 1.23,
      pantsX: 0.125, pantsTop: 0.107, pantsBottom: 0.078, pantsHeight: 0.87, pantsY: 0.515,
      waistRadius: 0.198, waistY: 0.975,
      skirtTop: 0.194, skirtBottom: 0.27, longSkirtBottom: 0.285,
      shoeX: 0.15, shoeY: 0.065, shoeZ: 0.065,
      neckRadius: 0.102, neckY: 1.455,
      shoeScale: [0.82, 0.56, 1.42],
    };
  }

  function addTop(item, texture, color, layer) {
    var front = materialFor(texture, color);
    var back = materialFor(null, color, { roughness:0.93 });
    var f = fit();
    var topRadius = layer ? f.layerTopRadius : f.topRadius;
    var bottomRadius = layer ? f.layerBottomRadius : f.bottomRadius;
    var height = layer ? f.layerTopHeight : f.topHeight;
    var y = layer ? f.layerTopY : f.topY;
    curvedPanel(clothes, {
      radiusTop:topRadius, radiusBottom:bottomRadius, height:height,
      x:0, y:y, z:0, zScale:0.7, frontMaterial:front, backMaterial:back,
    });
    var sleeveRadius = layer ? f.layerSleeveRadius : f.sleeveRadius;
    var sleeveLength = layer ? f.layerSleeveLength : f.sleeveLength;
    [-1, 1].forEach(function(side){
      var sleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(sleeveRadius, sleeveLength, 8, 18),
        materialFor(null, color, { roughness:0.93 })
      );
      sleeve.position.set(
        side * (layer ? f.layerSleeveX : f.sleeveX),
        layer ? f.layerSleeveY : f.sleeveY,
        -0.012
      );
      sleeve.rotation.z = side * -f.sleeveTilt;
      sleeve.scale.z = 0.86;
      sleeve.castShadow = true;
      clothes.add(sleeve);
    });
    ring(clothes, bottomRadius + 0.005, 0.011, color, 0, y - height / 2 + 0.008, 0, 0.7);
    if (!layer) {
      var neck = ring(clothes, f.neckRadius, 0.009, color, 0, f.neckY, 0, 0.82);
      neck.rotation.x = Math.PI / 2.35;
    }
  }

  function croppedTexture(texture, x, y, width, height) {
    if (!texture) return null;
    var clone = texture.clone();
    clone.repeat.set(width, height);
    clone.offset.set(x, y);
    clone.userData.wardropClone = true;
    clone.needsUpdate = true;
    return clone;
  }

  function addPants(item, texture, color) {
    var f = fit();
    [-1, 1].forEach(function(side){
      var half = croppedTexture(texture, side < 0 ? 0 : 0.5, 0, 0.5, 1);
      var front = materialFor(half, color);
      var back = materialFor(null, color, { roughness:0.94 });
      var group = new THREE.Group();
      group.position.x = side * f.pantsX;
      group.rotation.z = side * (isMannequin() ? 0.025 : 0.07);
      curvedPanel(group, {
        radiusTop:f.pantsTop, radiusBottom:f.pantsBottom, height:f.pantsHeight,
        x:0, y:f.pantsY, z:0, zScale:0.84,
        frontMaterial:front, backMaterial:back, arc:Math.PI * 0.78,
      });
      clothes.add(group);
    });
    var waist = new THREE.Mesh(
      new THREE.CylinderGeometry(f.waistRadius, f.waistRadius, 0.14, 36, 1, true),
      materialFor(null, color, { roughness:0.94 })
    );
    waist.position.y = f.waistY;
    waist.scale.z = 0.7;
    waist.castShadow = true;
    clothes.add(waist);
    ring(clothes, f.waistRadius - 0.001, 0.012, color, 0, f.waistY + 0.065, 0, 0.7);
  }

  function addSkirt(item, texture, color, long) {
    var f = fit();
    var height = long ? 0.76 : 0.47;
    var y = long ? 0.625 : 0.775;
    var bottomRadius = long ? f.longSkirtBottom : f.skirtBottom;
    curvedPanel(clothes, {
      radiusTop:f.skirtTop, radiusBottom:bottomRadius, height:height,
      x:0, y:y, z:0, zScale:0.74,
      frontMaterial:materialFor(texture, color),
      backMaterial:materialFor(null, color, { roughness:0.94 }),
      arc:Math.PI * 0.8,
    });
    var waist = new THREE.Mesh(
      new THREE.CylinderGeometry(f.skirtTop - 0.004, f.skirtTop - 0.004, 0.1, 32, 1, true),
      materialFor(null, color, { roughness:0.94 })
    );
    waist.position.y = isMannequin() ? 0.98 : 1.0;
    waist.scale.z = 0.7;
    clothes.add(waist);
    ring(clothes, bottomRadius - 0.003, 0.009, color, 0, y - height / 2 + 0.006, 0, 0.74);
  }

  function addDress(item, texture, color) {
    var topTexture = croppedTexture(texture, 0, 0.5, 1, 0.5);
    addTop({ category:'top', color:item.color }, topTexture, color, false);
    var bottomTexture = croppedTexture(texture, 0, 0, 1, 0.52);
    addSkirt({ category:'bottom', color:item.color }, bottomTexture, color, true);
    ring(clothes, 0.19, 0.014, color, 0, 0.99, 0, 0.71);
  }

  function addShoes(item, texture, color) {
    var f = fit();
    [-1, 1].forEach(function(side){
      var shoe = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 24, 18),
        materialFor(null, color, { roughness:0.72 })
      );
      shoe.position.set(side * f.shoeX, f.shoeY, f.shoeZ);
      shoe.scale.set(f.shoeScale[0], f.shoeScale[1], f.shoeScale[2]);
      shoe.castShadow = true;
      clothes.add(shoe);
      if (texture) {
        var patch = new THREE.Mesh(
          new THREE.PlaneGeometry(0.14, 0.13),
          new THREE.MeshStandardMaterial({ map:texture, transparent:true, alphaTest:0.08, side:THREE.DoubleSide, roughness:0.78 })
        );
        patch.position.set(side * f.shoeX, f.shoeY + 0.03, f.shoeZ + 0.14);
        patch.rotation.x = -0.35;
        clothes.add(patch);
      }
      var sole = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.025, 0.25),
        new THREE.MeshStandardMaterial({ color:0xf3ede8, roughness:0.85 })
      );
      sole.position.set(side * f.shoeX, 0.014, f.shoeZ + 0.01);
      clothes.add(sole);
    });
  }

  function addBag(item, texture, color) {
    var bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.28, 0.11),
      materialFor(null, color, { roughness:0.7 })
    );
    bag.position.set(0.39, 0.88, 0.03);
    bag.rotation.z = -0.08;
    bag.castShadow = true;
    clothes.add(bag);
    var handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.015, 8, 28, Math.PI),
      materialFor(null, color, { roughness:0.7 })
    );
    handle.position.set(0.39, 1.06, 0.03);
    clothes.add(handle);
    if (texture) {
      var front = new THREE.Mesh(
        new THREE.PlaneGeometry(0.25, 0.23),
        new THREE.MeshStandardMaterial({ map:texture, transparent:true, alphaTest:0.08, side:THREE.DoubleSide, roughness:0.75 })
      );
      front.position.set(0.39, 0.88, 0.091);
      front.rotation.z = -0.08;
      clothes.add(front);
    }
  }

  function addAccessory(item) {
    var color = item.color || '#C5A56A';
    var material = new THREE.MeshStandardMaterial({ color:color, metalness:0.68, roughness:0.27 });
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
    var hasTop = look.some(function(item){ return item.category === 'top'; });
    var hasBottom = look.some(function(item){ return item.category === 'bottom'; });
    var hasDress = look.some(function(item){ return item.category === 'dress'; });
    var hasShoes = look.some(function(item){ return item.category === 'shoes'; });
    var topHidden = hasTop || hasDress;
    var bottomHidden = hasBottom || hasDress;

    defaultParts.top.forEach(function(part){ part.visible = !topHidden; });
    defaultParts.bottom.forEach(function(part){ part.visible = !bottomHidden; });
    defaultParts.shoes.forEach(function(part){ part.visible = !hasShoes; });
    setUnderlayers(topHidden, bottomHidden);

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

  window.setModel = function(model) {
    if (model !== 'female' && model !== 'male' && model !== 'mannequin') return;
    if (model === avatarModel && currentModel) return;
    avatarModel = model;
    if (model !== 'mannequin') avatarGender = model;
    showModel(model);
  };

  window.setGender = function(gender) {
    if (gender !== 'female' && gender !== 'male') return;
    window.setModel(gender);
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
  showModel(avatarModel);

  function receive(event){
    try {
      var data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data.type === 'look') window.setLook(data.look);
      if (data.type === 'avatar') window.setAvatar(data.color);
      if (data.type === 'model') window.setModel(data.model);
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