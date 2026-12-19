/* School Management System – the moving background of the sign-in page, the opening screen and the Dashboard's top band (three.js).
 *
 * A calm field of fine dots that rolls like a slow wave and leans a little toward the pointer.
 * It is decoration only, and it is built so that it can never slow the school's work down:
 *   - it is loaded after the page is ready and idle;
 *   - the wave is worked out on the graphics chip (one draw call, about 6,000 dots), not in JavaScript;
 *   - it stops when the tab is hidden, when its band is scrolled out of view and on every screen other than the Dashboard;
 *   - on the Dashboard it draws at most 30 pictures a second;
 *   - it does not start on weak devices, with "reduce motion" or "data saver" on, or without WebGL.
 *
 * This file is the readable source. The website loads sms-scene.js, which is this file bundled with
 * the parts of three.js it uses (three.js is MIT licensed, © three.js authors).
 * To rebuild after a change:  npx esbuild sms-scene.source.js --bundle --minify --format=iife --outfile=sms-scene.js
 */
import { WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Points, ShaderMaterial, Color } from 'three';

function allowed() {
  try {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    var c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    return true;
  } catch (e) { return false; }
}

var live = null;

function start(host) {
  if (live || !host || !allowed()) return false;
  var canvas = document.createElement('canvas');
  canvas.className = 'smsScene';
  canvas.setAttribute('aria-hidden', 'true');
  var renderer;
  try { renderer = new WebGLRenderer({ canvas: canvas, antialias: false, alpha: true, powerPreference: 'low-power', stencil: false, depth: false }); }
  catch (e) { return false; }
  host.insertBefore(canvas, host.firstChild);

  var scene = new Scene();
  var camera = new PerspectiveCamera(46, 1, 0.1, 100);
  camera.position.set(0, 3.1, 9.5);
  camera.lookAt(0, 0.2, 0);

  // a grid of dots on the ground plane; the shader lifts them into a rolling wave
  var COLS = 120, ROWS = 50, n = COLS * ROWS, pos = new Float32Array(n * 3), k = 0;
  for (var z = 0; z < ROWS; z++) for (var x = 0; x < COLS; x++) {
    pos[k++] = (x / (COLS - 1) - 0.5) * 30;
    pos[k++] = 0;
    pos[k++] = (z / (ROWS - 1) - 0.5) * 16 - 2;
  }
  var geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  var mat = new ShaderMaterial({
    transparent: true, depthTest: false,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uInk: { value: new Color('#1d1d1f') }, uBlue: { value: new Color('#0071e3') }, uPointer: { value: 0 }, uGain: { value: 1 } },
    vertexShader: [
      'uniform float uTime; uniform float uPx; uniform float uPointer; varying float vA; varying float vH;',
      'void main(){',
      '  vec3 p = position;',
      '  float h = sin(p.x * 0.42 + uTime * 0.55) * 0.42 + sin(p.z * 0.6 + uTime * 0.38 + p.x * 0.13) * 0.36 + sin((p.x + p.z) * 0.21 - uTime * 0.24) * 0.5;',
      '  p.y = h + (p.x * uPointer) * 0.05;',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '  gl_PointSize = uPx * (2.0 + 16.0 / -mv.z);',
      '  vH = smoothstep(-0.6, 1.1, h);',
      '  vA = smoothstep(19.0, 6.0, -mv.z) * (1.0 - smoothstep(11.0, 15.0, abs(p.x)));',
      '}'].join('\n'),
    fragmentShader: [
      'uniform vec3 uInk; uniform vec3 uBlue; uniform float uGain; varying float vA; varying float vH;',
      'void main(){',
      '  float d = length(gl_PointCoord - 0.5);',
      '  float a = min(1.0, smoothstep(0.5, 0.18, d) * vA * mix(0.16, 0.78, vH) * uGain);',
      '  if (a < 0.01) discard;',
      '  gl_FragColor = vec4(mix(uInk, uBlue, smoothstep(0.25, 0.9, vH)), a);',
      '}'].join('\n')
  });
  scene.add(new Points(geo, mat));

  var px = 0, target = 0, raf = 0, t0 = performance.now(), slow = 0, last = t0, half = false, odd = false, paused = false, seen = true, io = null;
  function size() {
    var hs = live ? live.host : host, w = hs.clientWidth || window.innerWidth, h = hs.clientHeight || window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    mat.uniforms.uPx.value = dpr;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    // a device that cannot keep up (many frames slower than 20 per second) gets a still picture instead
    if (now - last > 50) { if (++slow > 40) { render((now - t0) / 1000); stop(true); return; } } else if (slow > 0) slow--;
    last = now;
    if (half && (odd = !odd)) return;        // the Dashboard band: every second frame is enough
    render((now - t0) / 1000);
  }
  function render(t) {
    px += (target - px) * 0.04;
    mat.uniforms.uTime.value = t;
    mat.uniforms.uPointer.value = px;
    camera.position.x = px * 0.9;
    camera.lookAt(0, 0.2, 0);
    renderer.render(scene, camera);
  }
  function onMove(e) { target = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 2; }
  function run() { if (!raf && live && !live.frozen && !paused && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function halt() { cancelAnimationFrame(raf); raf = 0; }
  function onVis() { if (document.hidden) halt(); else run(); }
  // the picture rests while its band is scrolled out of view
  function watch(el) {
    if (io) { io.disconnect(); io = null; }
    seen = true;
    if (!window.IntersectionObserver) return;
    io = new IntersectionObserver(function (list) { seen = list[list.length - 1].isIntersecting; if (seen) run(); else halt(); });
    io.observe(el);
  }
  // two looks: dark dots on the light pages, light dots on the Dashboard's blue band
  function look(name) {
    var hero = name === 'hero';
    mat.uniforms.uInk.value.set(hero ? '#bcdcff' : '#1d1d1f');
    mat.uniforms.uBlue.value.set(hero ? '#ffffff' : '#0071e3');
    mat.uniforms.uGain.value = hero ? 1.9 : 1;
    camera.fov = hero ? 30 : 46; camera.position.set(0, hero ? 2.5 : 3.1, hero ? 10.5 : 9.5);
    half = hero;
    if (hero && slow > 20) slow = 20;
  }
  function stop(keepPicture) {
    cancelAnimationFrame(raf); raf = 0;
    if (keepPicture) { if (live) live.frozen = true; return; }
    if (io) io.disconnect();
    window.removeEventListener('resize', size);
    window.removeEventListener('pointermove', onMove);
    document.removeEventListener('visibilitychange', onVis);
    geo.dispose(); mat.dispose(); renderer.dispose();
    try { var ext = renderer.getContext().getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) { }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    live = null;
  }
  window.addEventListener('resize', size, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  size();
  live = { stop: stop, host: host, frozen: false, canvas: canvas, size: size, look: look,
    put: function (h) { live.host = h; h.insertBefore(canvas, h.firstChild); paused = false; watch(h); size(); if (live.frozen) render((performance.now() - t0) / 1000); else run(); },
    park: function () { paused = true; halt(); if (io) { io.disconnect(); io = null; } if (canvas.parentNode) canvas.parentNode.removeChild(canvas); live.host = null; } };
  watch(host);
  canvas.style.opacity = '0';
  raf = requestAnimationFrame(function (now) { last = now; frame(now); canvas.style.opacity = ''; });
  return true;
}

window.SMS_SCENE = {
  start: function (host, name) { var ok = start(host); if (ok && live) { live.look(name); live.size(); } return ok; },
  stop: function () { if (live) live.stop(false); },
  // the same picture carries on behind the next page (sign-in → opening screen → Dashboard) without starting again
  move: function (host, name) { if (!live || !host) return; if (live.host !== host || !live.canvas.parentNode) { live.look(name); live.put(host); } },
  // kept ready, but neither drawn nor in the page (any screen other than the Dashboard)
  park: function () { if (live && live.host) live.park(); },
  alive: function () { return !!live; },
  host: function () { return live ? live.host : null; }
};
