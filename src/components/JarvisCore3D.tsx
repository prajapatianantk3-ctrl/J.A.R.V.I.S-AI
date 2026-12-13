import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CoreState, VisualizationMode } from '../types/jarvis';

interface JarvisCore3DProps {
  coreState: CoreState;
  audioLevel: number; // 0 to 1
  visualizationMode?: VisualizationMode;
  compact?: boolean;
  primaryColor?: string;
  secondaryColor?: string;
  coreGlowColor?: string;
  accentColor?: string;
  glowIntensity?: number;
  animationIntensity?: number;
  animationSpeed?: number;
  faceSize?: number;
  orbSize?: number;
  assistantName?: string;
  onModeToggle?: (mode: VisualizationMode) => void;
}

const _color = new THREE.Color();
const _targetColor = new THREE.Color();
const _secColor = new THREE.Color();
const _accentColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.32, 'rgba(186, 230, 253, 0.85)');
    grad.addColorStop(0.68, 'rgba(168, 85, 247, 0.25)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sculpts a clean humanoid holographic head geometry from a subdivided sphere
 * with distinct brow ridge, cheekbones, jawline taper, nose bridge, and orbital sockets.
 */
function buildSculptedHeadGeometry(radius: number, segW: number, segH: number): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(radius, segW, segH);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / radius; // -1 (chin) to +1 (crown)
    const isFront = z > 0;

    // Elongate head vertically and narrow laterally like a human skull
    y *= 1.24;
    x *= 0.84;
    z *= 0.94;

    // Taper lower jaw & chin
    if (ny < 0.05) {
      const jawT = Math.min(1, (-ny + 0.05) / 1.05);
      x *= 1 - jawT * 0.42;
      if (isFront) {
        z *= 1 - jawT * 0.12;
      } else {
        z *= 1 - jawT * 0.36; // tuck back of neck/jaw
      }
    }

    // Cheekbone & brow definition on front face
    if (isFront) {
      const absX = Math.abs(x) / radius;
      // Eye socket indentation around ny ~ 0.14..0.32, absX ~ 0.16..0.46
      const eyeYDist = Math.abs(ny - 0.21);
      const eyeXDist = Math.abs(absX - 0.30);
      if (eyeYDist < 0.16 && eyeXDist < 0.17) {
        const socketDepth = (1 - eyeYDist / 0.16) * (1 - eyeXDist / 0.17);
        z -= socketDepth * radius * 0.16;
      }

      // Subtle brow ridge above eye sockets
      if (ny > 0.30 && ny < 0.44 && absX < 0.56) {
        z += Math.sin(((ny - 0.30) / 0.14) * Math.PI) * radius * 0.07;
      }

      // Nose bridge protrusion along centerline
      if (absX < 0.14 && ny > -0.14 && ny < 0.28) {
        const noseH = 1 - Math.abs(ny - 0.02) / 0.24;
        const noseW = 1 - absX / 0.14;
        if (noseH > 0) {
          z += noseH * noseW * radius * 0.21;
        }
      }

      // Chin forward jut
      if (ny < -0.52 && absX < 0.28) {
        z += (1 - absX / 0.28) * radius * 0.1;
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

export const JarvisCore3D: React.FC<JarvisCore3DProps> = ({
  coreState,
  audioLevel,
  visualizationMode = 'face',
  compact = false,
  primaryColor = '#0EA5E9',
  secondaryColor = '#38BDF8',
  coreGlowColor = '#22D3EE',
  accentColor = '#22D3EE',
  glowIntensity = 1.0,
  animationIntensity = 1.0,
  animationSpeed = 1.0,
  faceSize = 1.0,
  orbSize = 1.0,
  assistantName = 'J.A.R.V.I.S. CLASSIC',
  onModeToggle,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef<CoreState>(coreState);
  const audioRef = useRef<number>(audioLevel);
  const modeRef = useRef<VisualizationMode>(visualizationMode);
  const themeRef = useRef({
    primaryColor,
    secondaryColor,
    coreGlowColor,
    accentColor,
    glowIntensity,
    animationIntensity,
    animationSpeed,
    faceSize,
    orbSize,
  });

  useEffect(() => {
    stateRef.current = coreState;
  }, [coreState]);

  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    modeRef.current = visualizationMode;
  }, [visualizationMode]);

  useEffect(() => {
    themeRef.current = {
      primaryColor,
      secondaryColor,
      coreGlowColor,
      accentColor,
      glowIntensity,
      animationIntensity,
      animationSpeed,
      faceSize,
      orbSize,
    };
  }, [
    primaryColor,
    secondaryColor,
    coreGlowColor,
    accentColor,
    glowIntensity,
    animationIntensity,
    animationSpeed,
    faceSize,
    orbSize,
  ]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = mount.clientWidth || 520;
    const height = mount.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030816, 0.028);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0.12, 6.1);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.65;
    controls.minPolarAngle = Math.PI * 0.3;
    controls.maxPolarAngle = Math.PI * 0.7;

    // 3-Point Lighting Rig
    const hemi = new THREE.HemisphereLight(0x38bdf8, 0x050d22, 1.3);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0x7dd3fc, 2.2);
    keyLight.position.set(3.5, 4.5, 5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xa855f7, 1.5);
    rimLight.position.set(-4.5, -2.5, -3.5);
    scene.add(rimLight);
    const coreLight = new THREE.PointLight(0x22d3ee, 4.2, 16);
    coreLight.position.set(0, 0.1, 1.4);
    scene.add(coreLight);

    const glowSprite = createRadialGlowTexture();
    const disposables: Array<{ dispose: () => void }> = [glowSprite, envTex];

    // =========================================================================
    // MODE A: REAL-TIME 3D HOLOGRAPHIC AI FACE
    // =========================================================================
    const faceGroup = new THREE.Group();
    scene.add(faceGroup);

    const headGeo = buildSculptedHeadGeometry(1.18, 28, 22);
    disposables.push(headGeo);

    // Translucent digital face surface
    const headSurfaceMat = new THREE.MeshPhysicalMaterial({
      color: 0x061b3a,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const headSurfaceMesh = new THREE.Mesh(headGeo, headSurfaceMat);
    faceGroup.add(headSurfaceMesh);
    disposables.push(headSurfaceMat);

    // Holographic wireframe skull lattice
    const headWireMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    const headWireMesh = new THREE.Mesh(headGeo, headWireMat);
    headWireMesh.scale.setScalar(1.008);
    faceGroup.add(headWireMesh);
    disposables.push(headWireMat);

    // Neural surface micro-nodes at head vertices
    const headNodeMat = new THREE.PointsMaterial({
      color: 0x67e8f9,
      size: 0.045,
      map: glowSprite,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const headNodes = new THREE.Points(headGeo, headNodeMat);
    faceGroup.add(headNodes);
    disposables.push(headNodeMat);

    // Glowing Eyes (Left & Right iris + pupil + eyelid shutters)
    const eyeRingGeo = new THREE.RingGeometry(0.08, 0.135, 32);
    const eyeCoreGeo = new THREE.CircleGeometry(0.055, 24);
    const eyeMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
    });
    const eyePupilMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    disposables.push(eyeRingGeo, eyeCoreGeo, eyeMat, eyePupilMat);

    const createEyeAssembly = (xOffset: number) => {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(xOffset, 0.24, 0.98);
      eyeHolder.rotation.y = xOffset * 0.22;

      const ring = new THREE.Mesh(eyeRingGeo, eyeMat);
      const pupil = new THREE.Mesh(eyeCoreGeo, eyePupilMat);
      pupil.position.z = 0.004;
      eyeHolder.add(ring, pupil);
      return eyeHolder;
    };

    const leftEye = createEyeAssembly(-0.34);
    const rightEye = createEyeAssembly(0.34);
    faceGroup.add(leftEye, rightEye);

    // Brow Holographic Accent Lines
    const browPts = [
      new THREE.Vector3(-0.48, 0.42, 0.96),
      new THREE.Vector3(-0.32, 0.46, 1.03),
      new THREE.Vector3(-0.16, 0.41, 1.03),
      new THREE.Vector3(0.16, 0.41, 1.03),
      new THREE.Vector3(0.32, 0.46, 1.03),
      new THREE.Vector3(0.48, 0.42, 0.96),
    ];
    const browGeo = new THREE.BufferGeometry().setFromPoints([
      browPts[0],
      browPts[1],
      browPts[1],
      browPts[2],
      browPts[3],
      browPts[4],
      browPts[4],
      browPts[5],
    ]);
    const browMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.78,
    });
    const browLines = new THREE.LineSegments(browGeo, browMat);
    faceGroup.add(browLines);
    disposables.push(browGeo, browMat);

    // Real-Time Speech-Synchronized Articulated Mouth Assembly
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.45, 0.97);
    faceGroup.add(mouthGroup);

    const lipPointCount = 13;
    const upperLipPositions = new Float32Array(lipPointCount * 3);
    const lowerLipPositions = new Float32Array(lipPointCount * 3);
    for (let i = 0; i < lipPointCount; i++) {
      const t = (i / (lipPointCount - 1)) * 2 - 1; // -1 to +1
      const x = t * 0.25;
      const bow = (1 - t * t) * 0.032;
      const curveZ = (1 - t * t) * 0.06;
      upperLipPositions[i * 3] = x;
      upperLipPositions[i * 3 + 1] = bow;
      upperLipPositions[i * 3 + 2] = curveZ;

      lowerLipPositions[i * 3] = x;
      lowerLipPositions[i * 3 + 1] = -bow * 0.7;
      lowerLipPositions[i * 3 + 2] = curveZ;
    }

    const upperLipGeo = new THREE.BufferGeometry();
    upperLipGeo.setAttribute('position', new THREE.BufferAttribute(upperLipPositions, 3));
    const lowerLipGeo = new THREE.BufferGeometry();
    lowerLipGeo.setAttribute('position', new THREE.BufferAttribute(lowerLipPositions, 3));

    const lipMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.95,
    });
    const upperLipLine = new THREE.Line(upperLipGeo, lipMat);
    const lowerLipLine = new THREE.Line(lowerLipGeo, lipMat);
    mouthGroup.add(upperLipLine, lowerLipLine);
    disposables.push(upperLipGeo, lowerLipGeo, lipMat);

    // Voice formant core glow bar inside mouth opening
    const formantGeo = new THREE.BoxGeometry(0.32, 0.035, 0.02);
    const formantMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const formantBar = new THREE.Mesh(formantGeo, formantMat);
    formantBar.position.set(0, 0, 0.025);
    mouthGroup.add(formantBar);
    disposables.push(formantGeo, formantMat);

    // Neck + Holo Collar + Orbital Data Rings around the AI Face
    const collarGeo = new THREE.CylinderGeometry(0.44, 0.62, 0.6, 20, 4, true);
    const collarMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const collarMesh = new THREE.Mesh(collarGeo, collarMat);
    collarMesh.position.set(0, -1.35, -0.05);
    faceGroup.add(collarMesh);
    disposables.push(collarGeo, collarMat);

    const faceRing1Geo = new THREE.TorusGeometry(1.78, 0.016, 12, 128);
    const faceRing2Geo = new THREE.TorusGeometry(2.04, 0.011, 10, 128);
    const faceRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.45,
    });
    const faceRing1 = new THREE.Mesh(faceRing1Geo, faceRingMat);
    faceRing1.rotation.set(Math.PI * 0.42, 0.14, 0);
    const faceRing2 = new THREE.Mesh(faceRing2Geo, faceRingMat);
    faceRing2.rotation.set(-Math.PI * 0.35, -0.18, 0);
    faceGroup.add(faceRing1, faceRing2);
    disposables.push(faceRing1Geo, faceRing2Geo, faceRingMat);

    // =========================================================================
    // MODE B: 3D HOLOGRAPHIC AI PARTICLE ORB
    // =========================================================================
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    // Inner glowing energy plasma core
    const orbCoreGeo = new THREE.IcosahedronGeometry(0.68, 3);
    const orbCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c3aed,
      emissive: 0xa855f7,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.3,
      transparent: true,
      opacity: 0.65,
    });
    const orbCoreMesh = new THREE.Mesh(orbCoreGeo, orbCoreMat);
    orbGroup.add(orbCoreMesh);
    disposables.push(orbCoreGeo, orbCoreMat);

    // 1,100 fluid holographic particles in purple / magenta / electric blue
    const orbParticleCount = 1100;
    const orbBasePositions = new Float32Array(orbParticleCount * 3);
    const orbDynamicPositions = new Float32Array(orbParticleCount * 3);
    const orbColors = new Float32Array(orbParticleCount * 3);
    const orbPhases = new Float32Array(orbParticleCount);

    const paletteColors = [
      new THREE.Color('#A855F7'), // Neural purple
      new THREE.Color('#E879F9'), // Magenta glow
      new THREE.Color('#38BDF8'), // Electric blue
      new THREE.Color('#22D3EE'), // Cyan accent
    ];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < orbParticleCount; i++) {
      const y = 1 - (i / (orbParticleCount - 1)) * 2;
      const rSlice = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const shellR = i % 5 === 0 ? 1.55 : i % 2 === 0 ? 1.24 : 1.02;

      const x = Math.cos(theta) * rSlice * shellR;
      const py = y * shellR;
      const z = Math.sin(theta) * rSlice * shellR;

      orbBasePositions[i * 3] = x;
      orbBasePositions[i * 3 + 1] = py;
      orbBasePositions[i * 3 + 2] = z;

      orbDynamicPositions[i * 3] = x;
      orbDynamicPositions[i * 3 + 1] = py;
      orbDynamicPositions[i * 3 + 2] = z;

      orbPhases[i] = (i * 0.37) % (Math.PI * 2);

      const c = paletteColors[i % paletteColors.length];
      orbColors[i * 3] = c.r;
      orbColors[i * 3 + 1] = c.g;
      orbColors[i * 3 + 2] = c.b;
    }

    const orbParticlesGeo = new THREE.BufferGeometry();
    const orbPosAttr = new THREE.BufferAttribute(orbDynamicPositions, 3);
    orbPosAttr.setUsage(THREE.DynamicDrawUsage);
    orbParticlesGeo.setAttribute('position', orbPosAttr);
    orbParticlesGeo.setAttribute('color', new THREE.BufferAttribute(orbColors, 3));

    const orbParticlesMat = new THREE.PointsMaterial({
      size: 0.105,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const orbParticlePoints = new THREE.Points(orbParticlesGeo, orbParticlesMat);
    orbGroup.add(orbParticlePoints);
    disposables.push(orbParticlesGeo, orbParticlesMat);

    // Fluid Halo Trail Rings around the Particle Orb
    const orbTrail1Geo = new THREE.TorusGeometry(1.88, 0.014, 12, 128);
    const orbTrail2Geo = new THREE.TorusGeometry(2.14, 0.011, 12, 128);
    const orbTrailMat1 = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.52,
    });
    const orbTrailMat2 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.44,
    });
    const orbTrail1 = new THREE.Mesh(orbTrail1Geo, orbTrailMat1);
    orbTrail1.rotation.set(Math.PI * 0.34, 0.2, 0);
    const orbTrail2 = new THREE.Mesh(orbTrail2Geo, orbTrailMat2);
    orbTrail2.rotation.set(-Math.PI * 0.28, -0.3, 0.25);
    orbGroup.add(orbTrail1, orbTrail2);
    disposables.push(orbTrail1Geo, orbTrail2Geo, orbTrailMat1, orbTrailMat2);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let smoothedAudio = 0;
    let nextBlinkAt = 2.4;
    let blinkAmount = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 75);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 75);
      }
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const mode = stateRef.current;
      const vizMode = modeRef.current;
      const theme = themeRef.current;
      const targetAudio = audioRef.current;

      smoothedAudio = THREE.MathUtils.damp(smoothedAudio, targetAudio, 15, delta);

      const intensityMult = Math.max(0.25, theme.animationIntensity ?? 1.0);
      const speedCfg = Math.max(0.3, theme.animationSpeed ?? 1.0);
      const glowMult = Math.max(0.25, theme.glowIntensity ?? 1.0);

      // State-aware + Theme-synchronized coloring
      if (mode === 'thinking') {
        _targetColor.setHex(0xf59e0b);
      } else if (mode === 'error') {
        _targetColor.setHex(0xf43f5e);
      } else {
        _targetColor.set(theme.coreGlowColor || '#22D3EE');
      }
      _secColor.set(theme.secondaryColor || '#38BDF8');
      _accentColor.set(theme.accentColor || '#22D3EE');

      _color.copy(coreLight.color).lerp(_targetColor, Math.min(1, delta * 7));
      coreLight.color.copy(_color);
      coreLight.intensity = (3.1 + Math.sin(elapsed * 2.8) * 0.4 + smoothedAudio * 4.5) * glowMult;

      // Switch group visibility cleanly
      faceGroup.visible = vizMode === 'face';
      orbGroup.visible = vizMode === 'orb';

      if (vizMode === 'face') {
        const fScale = Math.max(0.7, Math.min(1.45, theme.faceSize ?? 1.0));
        faceGroup.scale.setScalar(fScale);

        headSurfaceMat.color.set(theme.primaryColor || '#0EA5E9');
        headSurfaceMat.emissive.copy(_color);
        headSurfaceMat.emissiveIntensity = (0.3 + smoothedAudio * 0.75) * glowMult;
        headWireMat.color.copy(_color);
        headWireMat.opacity = Math.min(0.85, (0.34 + smoothedAudio * 0.28) * glowMult);
        headNodeMat.color.copy(_secColor);
        eyeMat.color.copy(_accentColor);
        browMat.color.copy(_secColor);
        lipMat.color.copy(_accentColor);
        formantMat.color.copy(_secColor);
        collarMat.color.set(theme.primaryColor || '#0EA5E9');
        faceRingMat.color.copy(_secColor);

        if (!prefersReduced) {
          // Subtle natural head movement + listening tilt + idle breathing
          const breatheY = Math.sin(elapsed * 1.45 * speedCfg) * 0.045 * intensityMult;
          const idleYaw = Math.sin(elapsed * 0.55 * speedCfg) * 0.14 * intensityMult;
          const idlePitch = Math.sin(elapsed * 0.82 * speedCfg) * 0.055 * intensityMult;
          const listenLean = mode === 'listening' ? 0.06 : 0;
          const speakHeadNod =
            mode === 'speaking' ? Math.sin(elapsed * 9.5) * smoothedAudio * 0.08 : 0;

          faceGroup.position.y = breatheY;
          faceGroup.rotation.y = THREE.MathUtils.damp(
            faceGroup.rotation.y,
            idleYaw + (mode === 'thinking' ? Math.sin(elapsed * 2.2) * 0.22 : 0),
            6,
            delta,
          );
          faceGroup.rotation.x = THREE.MathUtils.damp(
            faceGroup.rotation.x,
            idlePitch + listenLean + speakHeadNod,
            8,
            delta,
          );

          faceRing1.rotation.z += delta * 0.55 * speedCfg * (mode === 'thinking' ? 2.4 : 1);
          faceRing2.rotation.z -= delta * 0.4 * speedCfg * (mode === 'listening' ? 1.8 : 1);
        }

        // Natural Eye Blinking + Listening Focus Glow
        if (elapsed >= nextBlinkAt) {
          blinkAmount += delta * 9;
          if (blinkAmount >= Math.PI) {
            blinkAmount = 0;
            nextBlinkAt = elapsed + 2.3 + Math.random() * 2.8;
          }
        }
        const lidScaleY = Math.max(0.08, 1 - Math.sin(blinkAmount) * 0.92);
        const listenEyeScale = mode === 'listening' ? 1.12 + Math.sin(elapsed * 6) * 0.05 : 1.0;
        leftEye.scale.set(listenEyeScale, lidScaleY * listenEyeScale, 1);
        rightEye.scale.set(listenEyeScale, lidScaleY * listenEyeScale, 1);

        // Real-time audio-synchronized mouth articulation
        const mouthOpen =
          mode === 'speaking'
            ? Math.min(0.24, 0.03 + smoothedAudio * 0.24 + Math.abs(Math.sin(elapsed * 15)) * smoothedAudio * 0.08)
            : mode === 'listening'
              ? 0.015 + Math.sin(elapsed * 4) * 0.008
              : 0.006;

        const uAttr = upperLipGeo.attributes.position as THREE.BufferAttribute;
        const lAttr = lowerLipGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < lipPointCount; i++) {
          const t = (i / (lipPointCount - 1)) * 2 - 1;
          const env = 1 - t * t;
          const bow = env * 0.028;
          uAttr.setY(i, bow + env * mouthOpen * 0.42);
          lAttr.setY(i, -bow * 0.7 - env * mouthOpen * 0.92);
        }
        uAttr.needsUpdate = true;
        lAttr.needsUpdate = true;

        formantBar.scale.x = 0.65 + smoothedAudio * 0.85;
        formantBar.scale.y = 0.4 + mouthOpen * 10;
        formantMat.opacity = mode === 'speaking' ? Math.min(0.95, 0.35 + smoothedAudio * 0.9) : 0.2;
      } else {
        // MODE B: 3D HOLOGRAPHIC PARTICLE ORB
        const oScale = Math.max(0.7, Math.min(1.45, theme.orbSize ?? 1.0));
        orbGroup.scale.setScalar(oScale);

        orbCoreMat.color.set(theme.primaryColor || '#A855F7');
        orbCoreMat.emissive.copy(_color);
        orbCoreMat.emissiveIntensity = (0.7 + smoothedAudio * 1.4) * glowMult;
        orbTrailMat1.color.copy(_color);
        orbTrailMat2.color.copy(_secColor);
        orbParticlesMat.size = (0.095 + smoothedAudio * 0.045) * Math.sqrt(glowMult);

        const speedFactor =
          speedCfg *
          (mode === 'thinking'
            ? 2.4
            : mode === 'speaking'
              ? 1.65 + smoothedAudio * 1.3
              : mode === 'listening'
                ? 1.35
                : 0.85);

        if (!prefersReduced) {
          orbGroup.position.y = Math.sin(elapsed * 1.35 * speedCfg) * 0.06 * intensityMult;
          orbParticlePoints.rotation.y += delta * 0.28 * speedFactor;
          orbParticlePoints.rotation.x = Math.sin(elapsed * 0.42 * speedCfg) * 0.16;
          orbCoreMesh.rotation.y -= delta * 0.45 * speedFactor;
          orbTrail1.rotation.z += delta * 0.58 * speedFactor;
          orbTrail2.rotation.y -= delta * 0.46 * speedFactor;
        }

        // Fluid amplitude-reactive displacement across all 1,100 orb particles
        const posAttr = orbParticlesGeo.attributes.position as THREE.BufferAttribute;
        const waveAmp =
          (mode === 'speaking'
            ? 0.12 + smoothedAudio * 0.34
            : mode === 'listening'
              ? 0.08 + Math.sin(elapsed * 5) * 0.03
              : mode === 'thinking'
                ? 0.11
                : 0.045) * intensityMult;
        const radialExpand = 1 + smoothedAudio * 0.24 * intensityMult;

        for (let i = 0; i < orbParticleCount; i++) {
          const bx = orbBasePositions[i * 3];
          const by = orbBasePositions[i * 3 + 1];
          const bz = orbBasePositions[i * 3 + 2];
          const phase = orbPhases[i];
          const wave =
            Math.sin(elapsed * 2.6 * speedCfg + phase + by * 2.4) * waveAmp * 0.55 +
            Math.cos(elapsed * 1.9 * speedCfg + bx * 2.1) * waveAmp * 0.45;
          const mult = radialExpand + wave;
          posAttr.setXYZ(i, bx * mult, by * mult, bz * mult);
        }
        posAttr.needsUpdate = true;

        orbCoreMesh.scale.setScalar(1 + smoothedAudio * 0.24 * intensityMult + Math.sin(elapsed * 2.2) * 0.03);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const handleResize = () => {
      if (!mount || disposed) return;
      const w = mount.clientWidth || 520;
      const h = mount.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const stateBadge =
    coreState === 'listening'
      ? 'LISTENING · AUDIO INPUT LIVE'
      : coreState === 'thinking'
        ? 'PROCESSING · GEMINI SYNTHESIS'
        : coreState === 'speaking'
          ? 'SPEAKING · VOICE SYNC ACTIVE'
          : coreState === 'error'
            ? 'ATTENTION REQUIRED'
            : visualizationMode === 'face'
              ? 'AI FACE HOLOGRAM · STANDBY'
              : 'PARTICLE ORB · STANDBY';

  return (
    <div
      className={`relative flex flex-col justify-between w-full ${
        compact ? 'h-[320px]' : 'h-[470px] sm:h-[525px] xl:h-[575px]'
      }`}
    >
      {/* Top Unboxed HUD Bar + Mode Switch */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-1">
        <div className="pointer-events-none select-none min-w-0">
          <div className="text-[11px] font-mono tracking-[0.24em] hud-text-accent truncate">
            {stateBadge}
          </div>
          <div className="text-sm sm:text-base font-display font-bold tracking-[0.16em] text-white truncate">
            {assistantName.toUpperCase()}
          </div>
        </div>

        {onModeToggle && (
          <div className="inline-flex rounded-xl bg-[#040B1D]/90 border hud-border-subtle p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onModeToggle('face')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                visualizationMode === 'face'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              AI Face
            </button>
            <button
              type="button"
              onClick={() => onModeToggle('orb')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                visualizationMode === 'orb'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Particle Orb
            </button>
          </div>
        )}
      </div>

      {/* Isolated WebGL mount container */}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        aria-label={
          visualizationMode === 'face'
            ? 'Interactive 3D Holographic AI Face'
            : 'Interactive 3D Holographic AI Particle Orb'
        }
      />

      {contextLost && (
        <div className="relative z-10 m-auto px-4 py-2 rounded-xl bg-amber-950/80 border border-amber-500/40 text-xs text-amber-200 font-mono">
          Restoring WebGL 3D Visualization Context...
        </div>
      )}

      {/* Subtle Bottom Helper Readout (never obscures AI Face eyes/mouth) */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between text-[10px] font-mono text-slate-400 px-1 select-none">
        <span>{visualizationMode === 'face' ? 'MODE A · HOLOGRAPHIC FACE' : 'MODE B · NEURAL PARTICLE ORB'}</span>
        <span className="hud-text-accent tabular-nums">
          SYNC {Math.round(audioLevel * 100)}%
        </span>
      </div>
    </div>
  );
};
