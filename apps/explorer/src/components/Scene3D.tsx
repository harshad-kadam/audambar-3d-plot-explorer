import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment, Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  BRAND_COLORS,
  LOCKED_PLOTS,
  PLOT_BY_NUMBER,
  SITE_ANCHORS,
  STREET_LIGHT_ANCHORS,
  type PlotGeometry,
  type PublicPlot,
} from '@audambar/shared';
import type { CameraPresetKey, HoveredPlotInfo, StatusFilter, TimeOfDay } from '../types';

interface Scene3DProps {
  plots: PublicPlot[];
  timeOfDay: TimeOfDay;
  statusFilter: StatusFilter;
  selectedPlotNumber: string | null;
  cameraRequest: { key: CameraPresetKey | 'plot'; plotNumber?: string; nonce: number } | null;
  onHoverPlot: (info: HoveredPlotInfo | null) => void;
  onSelectPlot: (plotNumber: string) => void;
  onBackgroundClick: () => void;
}

const PRESET_VIEWS: Record<
  CameraPresetKey,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: {
    pos: [-165, 165, -315],
    target: [8, 0, 12],
  },
  entrance: {
    pos: [
      SITE_ANCHORS.archPos.x - SITE_ANCHORS.north.tx * 28 - SITE_ANCHORS.north.nx * 9,
      9.2,
      SITE_ANCHORS.archPos.z - SITE_ANCHORS.north.tz * 28 - SITE_ANCHORS.north.nz * 9,
    ],
    target: [SITE_ANCHORS.archPos.x, 4.0, SITE_ANCHORS.archPos.z],
  },
  road: {
    pos: [
      SITE_ANCHORS.north.x + SITE_ANCHORS.north.tx * 38,
      14,
      SITE_ANCHORS.north.z + SITE_ANCHORS.north.tz * 38,
    ],
    target: [SITE_ANCHORS.mid.x, 1.5, SITE_ANCHORS.mid.z],
  },
  temple: {
    pos: [
      SITE_ANCHORS.templePos.x - 30,
      14.5,
      SITE_ANCHORS.templePos.z - 28,
    ],
    target: [SITE_ANCHORS.templePos.x + 1, 4.8, SITE_ANCHORS.templePos.z + 2],
  },
};

function createSoilTextures(baseHex: string, speckHexA: string, speckHexB: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Subtle tilled soil furrow bands + organic pebbles/clods
  for (let y = 0; y < size; y += 6) {
    const shade = Math.sin((y / size) * Math.PI * 16) * 0.08;
    cCtx.fillStyle = shade > 0 ? speckHexB : speckHexA;
    cCtx.globalAlpha = Math.abs(shade);
    cCtx.fillRect(0, y, size, 4);
    bCtx.fillStyle = shade > 0 ? '#9C9C9C' : '#646464';
    bCtx.globalAlpha = 0.25;
    bCtx.fillRect(0, y, size, 4);
  }
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.4;
    cCtx.fillStyle = rand() > 0.5 ? speckHexA : speckHexB;
    cCtx.globalAlpha = 0.12 + rand() * 0.20;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const g = Math.floor(90 + rand() * 90);
    bCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.globalAlpha = 0.35;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bCtx.fill();
  }
  cCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.6, 1.6);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.6, 1.6);
  return { map, bumpMap };
}

function createPlotLabelTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '700 60px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.62)';
  ctx.strokeText(label, 64, 66);
  ctx.fillStyle = '#FFF9EE';
  ctx.fillText(label, 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArchSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2B1A0E';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.strokeStyle = '#E5A84B';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 1004, 140);
  ctx.fillStyle = '#F2C166';
  ctx.font = '700 76px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AUDAMBAR', 512, 66);
  ctx.fillStyle = '#FAF3E3';
  ctx.font = '500 28px Inter, sans-serif';
  ctx.fillText('BEYOND LAND  ·  A LEGACY', 512, 122);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlotQuadGeometry(geo: PlotGeometry): THREE.BufferGeometry {
  const cx = geo.center.x;
  const cz = geo.center.z;
  const pts = geo.corners.map((c) => {
    const dx = c.x - cx;
    const dz = c.z - cz;
    const len = Math.hypot(dx, dz) || 1;
    const shrink = 0.13;
    return [c.x - (dx / len) * shrink, 0.095, c.z - (dz / len) * shrink] as const;
  });

  const positions = new Float32Array([
    pts[0][0], pts[0][1], pts[0][2],
    pts[1][0], pts[1][1], pts[1][2],
    pts[2][0], pts[2][1], pts[2][2],
    pts[3][0], pts[3][1], pts[3][2],
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  bg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bg.setIndex([0, 1, 2, 0, 2, 3]);
  bg.computeVertexNormals();
  return bg;
}

function BlenderSiteModel({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const { scene } = useGLTF('/models/audambar_site.glb');
  const riverTexRef = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const name = mesh.name || '';
        const isGround = name.includes('Ground') || name.includes('Farm') || name.includes('River');
        mesh.receiveShadow = true;
        mesh.castShadow = !isGround && !name.includes('Linings') && !name.includes('Dashes') && !name.includes('Road');

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (!mat) return;
        if (name.includes('Bulbs') || name.includes('Lantern') || name.includes('DiyaLamp')) {
          mat.emissive = new THREE.Color('#FFD07A');
          mat.emissiveIntensity =
            timeOfDay === 'night' ? 5.6 : timeOfDay === 'golden' ? 2.8 : 0.35;
          mat.needsUpdate = true;
        }
        if (name.includes('WindowsLit')) {
          if (timeOfDay === 'day') {
            mat.color.set('#1F2C3A');
            mat.emissive = new THREE.Color('#000000');
            mat.emissiveIntensity = 0;
            mat.roughness = 0.2;
          } else {
            mat.color.set('#FFE3A8');
            mat.emissive = new THREE.Color('#FFBE62');
            mat.emissiveIntensity = timeOfDay === 'night' ? 2.1 : 0.85;
            mat.roughness = 0.35;
          }
          mat.needsUpdate = true;
        }
        if (name.includes('RiverWater')) {
          if (mat.map) {
            mat.map.wrapS = THREE.RepeatWrapping;
            mat.map.wrapT = THREE.RepeatWrapping;
            riverTexRef.current = mat.map;
          }
          // Toned-down envMap reflection so river always stays rich blue-teal without white glare!
          mat.roughness = timeOfDay === 'night' ? 0.45 : 0.62;
          mat.metalness = 0.04;
          mat.envMapIntensity = 0.22;
          mat.color.set(
            timeOfDay === 'night' ? '#122E44' : timeOfDay === 'golden' ? '#24526A' : '#246B8A'
          );
          mat.needsUpdate = true;
        }
      }
    });
  }, [scene, timeOfDay]);

  // Subtle living water current shimmer on the southern river
  useFrame((_, delta) => {
    if (riverTexRef.current) {
      riverTexRef.current.offset.y += Math.min(delta, 0.05) * 0.025;
      riverTexRef.current.offset.x += Math.min(delta, 0.05) * 0.008;
    }
  });

  return <primitive object={scene} />;
}

function EntranceArchSignboard({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const tex = useMemo(() => createArchSignTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);

  const archAngle = -(SITE_ANCHORS.north.angleRad - Math.PI);
  return (
    <group
      position={[SITE_ANCHORS.archPos.x, 6.55, SITE_ANCHORS.archPos.z]}
      rotation={[0, archAngle, 0]}
    >
      <mesh position={[0, 0, -0.84]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[6.3, 0.88]} />
        <meshStandardMaterial
          map={tex}
          roughness={0.35}
          emissive="#E5A84B"
          emissiveMap={tex}
          emissiveIntensity={timeOfDay === 'night' ? 0.9 : timeOfDay === 'golden' ? 0.45 : 0.12}
        />
      </mesh>
      <mesh position={[0, 0, 0.84]}>
        <planeGeometry args={[6.3, 0.88]} />
        <meshStandardMaterial
          map={tex}
          roughness={0.35}
          emissive="#E5A84B"
          emissiveMap={tex}
          emissiveIntensity={timeOfDay === 'night' ? 0.9 : timeOfDay === 'golden' ? 0.45 : 0.12}
        />
      </mesh>
    </group>
  );
}

interface PlotMeshProps {
  geo: PlotGeometry;
  status: 'available' | 'sold';
  isHovered: boolean;
  isSelected: boolean;
  dimmed: boolean;
  soilTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  soldTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  onPointerOver: (e: ThreeEvent<PointerEvent>, geo: PlotGeometry) => void;
  onPointerMove: (e: ThreeEvent<PointerEvent>, geo: PlotGeometry) => void;
  onPointerOut: () => void;
  onTap: (geo: PlotGeometry) => void;
}

const PlotPad = React.memo(function PlotPad({
  geo,
  status,
  isHovered,
  isSelected,
  dimmed,
  soilTex,
  soldTex,
  onPointerOver,
  onPointerMove,
  onPointerOut,
  onTap,
}: PlotMeshProps) {
  const geom = useMemo(() => buildPlotQuadGeometry(geo), [geo]);
  const labelTex = useMemo(() => createPlotLabelTexture(geo.plotNumber), [geo.plotNumber]);

  useEffect(() => {
    return () => {
      geom.dispose();
      labelTex.dispose();
    };
  }, [geom, labelTex]);

  const isSold = status === 'sold';
  const color = isSold
    ? isHovered || isSelected
      ? BRAND_COLORS.soldRedHover
      : BRAND_COLORS.soldRed
    : isHovered || isSelected
      ? BRAND_COLORS.availableSoilHover
      : BRAND_COLORS.availableSoil;

  const downPos = useRef<{ x: number; y: number } | null>(null);
  const texSet = isSold ? soldTex : soilTex;

  return (
    <group>
      <mesh
        geometry={geom}
        receiveShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          onPointerOver(e, geo);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          onPointerMove(e, geo);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onPointerOut();
        }}
        onPointerDown={(e) => {
          downPos.current = { x: e.clientX, y: e.clientY };
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (downPos.current) {
            const dist = Math.hypot(
              e.clientX - downPos.current.x,
              e.clientY - downPos.current.y
            );
            if (dist > 8) return;
          }
          onTap(geo);
        }}
      >
        <meshStandardMaterial
          map={texSet.map}
          bumpMap={texSet.bumpMap}
          bumpScale={0.09}
          color={color}
          roughness={0.92}
          metalness={0.01}
          transparent={dimmed}
          opacity={dimmed ? 0.28 : 1}
          emissive={isSelected ? '#E5A84B' : isHovered ? (isSold ? '#FF6A5C' : '#D99B58') : '#000000'}
          emissiveIntensity={isSelected ? 0.34 : isHovered ? 0.22 : 0}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        position={[geo.center.x, 0.135, geo.center.z]}
        rotation={[-Math.PI / 2, 0, -geo.roadAngleRad + Math.PI / 2]}
      >
        <planeGeometry args={[5.1, 5.1]} />
        <meshBasicMaterial
          map={labelTex}
          transparent
          opacity={dimmed ? 0.2 : 0.94}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
});

/**
 * True Zoom-to-Cursor (desktop wheel + trackpad pinch) & Zoom-to-Pinch-Midpoint (mobile touch)!
 * Scales BOTH camera.position AND controls.target around the exact raycast ground point y=0
 * so the spot under your cursor or between your fingers stays locked in place while zooming.
 */
function SmartZoomController({
  controlsRef,
  onCancelGlide,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  onCancelGlide: () => void;
}) {
  const { camera, gl } = useThree();

  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const tmp = new THREE.Vector3();

    const MIN_DIST = 10;
    const MAX_DIST = 540;

    const getGroundPoint = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = dom.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const ok = raycaster.ray.intersectPlane(groundPlane, hit);
      if (!ok) return null;
      // Only accept sensible forward points (not behind camera or absurdly far on the horizon)
      if (hit.distanceTo(camera.position) > 950) return null;
      hit.x = THREE.MathUtils.clamp(hit.x, -560, 560);
      hit.z = THREE.MathUtils.clamp(hit.z, -560, 560);
      hit.y = 0;
      return hit.clone();
    };

    const applyZoomAt = (clientX: number, clientY: number, scaleFactor: number) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      onCancelGlide();

      const anchor = getGroundPoint(clientX, clientY) ?? ctrl.target.clone();
      const prevCamDist = camera.position.distanceTo(ctrl.target);
      const nextCamDist = THREE.MathUtils.clamp(prevCamDist * scaleFactor, MIN_DIST, MAX_DIST);
      const k = prevCamDist > 0.001 ? nextCamDist / prevCamDist : 1;
      if (Math.abs(k - 1) < 0.0001) return;

      // Exact homothetic zoom around ground anchor P: C' = P + k*(C-P), T' = P + k*(T-P)
      tmp.copy(camera.position).sub(anchor).multiplyScalar(k).add(anchor);
      if (tmp.y < 2.2) tmp.y = 2.2;
      camera.position.copy(tmp);

      ctrl.target.sub(anchor).multiplyScalar(k).add(anchor);
      ctrl.target.y = 0;
      ctrl.target.x = THREE.MathUtils.clamp(ctrl.target.x, -450, 450);
      ctrl.target.z = THREE.MathUtils.clamp(ctrl.target.z, -450, 450);
      ctrl.update();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Smooth cross-platform wheel & trackpad pinch scaling
      const dy = Math.max(-180, Math.min(180, e.deltaY));
      const sensitivity = e.ctrlKey ? 0.008 : 0.0022;
      const scale = Math.exp(dy * sensitivity);
      applyZoomAt(e.clientX, e.clientY, scale);
    };

    // Mobile 2-finger pinch zoom anchored to finger midpoint
    let lastPinchDist: number | null = null;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastPinchDist = Math.hypot(dx, dy);
      } else {
        lastPinchDist = null;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const midX = (t0.clientX + t1.clientX) * 0.5;
        const midY = (t0.clientY + t1.clientY) * 0.5;
        if (lastPinchDist && dist > 10) {
          const scale = THREE.MathUtils.clamp(lastPinchDist / dist, 0.72, 1.38);
          applyZoomAt(midX, midY, scale);
        }
        lastPinchDist = dist;
      }
    };
    const onTouchEnd = () => {
      lastPinchDist = null;
    };

    // Double-click desktop zoom straight onto clicked ground location
    const onDblClick = (e: MouseEvent) => {
      applyZoomAt(e.clientX, e.clientY, 0.52);
    };

    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: false });
    dom.addEventListener('touchend', onTouchEnd, { passive: true });
    dom.addEventListener('dblclick', onDblClick);

    return () => {
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
      dom.removeEventListener('dblclick', onDblClick);
    };
  }, [camera, gl, controlsRef, onCancelGlide]);

  return null;
}

function CameraRig({
  cameraRequest,
  controlsRef,
  cancelRef,
}: {
  cameraRequest: Scene3DProps['cameraRequest'];
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  cancelRef: React.MutableRefObject<() => void>;
}) {
  const { camera } = useThree();
  const goalPos = useRef<THREE.Vector3 | null>(null);
  const goalTarget = useRef<THREE.Vector3 | null>(null);

  cancelRef.current = () => {
    goalPos.current = null;
    goalTarget.current = null;
  };

  useEffect(() => {
    if (!cameraRequest) return;
    if (cameraRequest.key === 'plot' && cameraRequest.plotNumber) {
      const g = PLOT_BY_NUMBER.get(cameraRequest.plotNumber);
      if (g) {
        goalTarget.current = new THREE.Vector3(g.center.x, 0, g.center.z);
        const sideSign = g.column === 'east' ? -1 : 1;
        goalPos.current = new THREE.Vector3(
          g.center.x + sideSign * 26,
          26,
          g.center.z - 22
        );
      }
      return;
    }
    const preset = PRESET_VIEWS[cameraRequest.key as CameraPresetKey];
    if (preset) {
      goalPos.current = new THREE.Vector3(...preset.pos);
      goalTarget.current = new THREE.Vector3(...preset.target);
    }
  }, [cameraRequest]);

  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const cancel = () => {
      goalPos.current = null;
      goalTarget.current = null;
    };
    ctrl.addEventListener('start', cancel);
    return () => ctrl.removeEventListener('start', cancel);
  }, [controlsRef]);

  useFrame((_, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl || !goalPos.current || !goalTarget.current) return;
    const dist = camera.position.distanceTo(goalPos.current);
    const speed = dist > 120 ? 11.0 : 7.5;
    const step = 1 - Math.exp(-Math.min(delta, 0.12) * speed);
    camera.position.lerp(goalPos.current, step);
    ctrl.target.lerp(goalTarget.current, step);
    ctrl.update();
    if (
      camera.position.distanceTo(goalPos.current) < 0.8 &&
      ctrl.target.distanceTo(goalTarget.current) < 0.5
    ) {
      camera.position.copy(goalPos.current);
      ctrl.target.copy(goalTarget.current);
      ctrl.update();
      goalPos.current = null;
      goalTarget.current = null;
    }
  });

  return null;
}

function LightingRig({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const shadowSize = isMobile ? 1024 : 2048;

  const cfg = useMemo(() => {
    if (timeOfDay === 'night') {
      return {
        bg: '#0E192B',
        fog: '#142238',
        ambient: 0.34,
        hemiSky: '#4A6696',
        hemiGround: '#2A2118',
        hemiInt: 0.58,
        sunColor: '#AEC8F0',
        sunInt: 0.62,
        sunPos: [-90, 120, -80] as [number, number, number],
      };
    }
    if (timeOfDay === 'golden') {
      return {
        bg: '#E8A56C',
        fog: '#E3B288',
        ambient: 0.34,
        hemiSky: '#FFD29E',
        hemiGround: '#5A402A',
        hemiInt: 0.72,
        sunColor: '#FFB36B',
        sunInt: 2.3,
        sunPos: [-210, 48, 130] as [number, number, number],
      };
    }
    return {
      bg: '#BED8F2',
      fog: '#D6E6F5',
      ambient: 0.38,
      hemiSky: '#DCEEFF',
      hemiGround: '#7C654C',
      hemiInt: 0.82,
      sunColor: '#FFF3DA',
      sunInt: 2.6,
      sunPos: [150, 230, -140] as [number, number, number],
    };
  }, [timeOfDay]);

  return (
    <>
      <color attach="background" args={[cfg.bg]} />
      <fog attach="fog" args={[cfg.fog, 320, 1080]} />

      {/* Realistic atmospheric sky dome + night stars */}
      {timeOfDay === 'day' && (
        <Sky
          distance={4500}
          sunPosition={[150, 95, -140]}
          turbidity={4.2}
          rayleigh={0.9}
          mieCoefficient={0.004}
          mieDirectionalG={0.8}
        />
      )}
      {timeOfDay === 'golden' && (
        <Sky
          distance={4500}
          sunPosition={[-210, 20, 130]}
          turbidity={8.5}
          rayleigh={2.2}
          mieCoefficient={0.008}
          mieDirectionalG={0.86}
        />
      )}
      {timeOfDay === 'night' && (
        <Stars radius={420} depth={80} count={1400} factor={4} saturation={0} fade speed={0.4} />
      )}

      <ambientLight intensity={cfg.ambient} />
      <hemisphereLight args={[cfg.hemiSky, cfg.hemiGround, cfg.hemiInt]} />
      <directionalLight
        position={cfg.sunPos}
        intensity={cfg.sunInt}
        color={cfg.sunColor}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-300}
        shadow-camera-right={300}
        shadow-camera-top={340}
        shadow-camera-bottom={-340}
        shadow-camera-near={10}
        shadow-camera-far={760}
        shadow-bias={-0.0005}
      />
      <Environment
        preset="park"
        environmentIntensity={timeOfDay === 'night' ? 0.16 : timeOfDay === 'golden' ? 0.42 : 0.72}
      />

      {/* Warm street lights active in Golden-Hour & Night modes */}
      {timeOfDay !== 'day' &&
        STREET_LIGHT_ANCHORS.filter((_, idx) => idx % 2 === 0).map((lt, idx) => (
          <pointLight
            key={idx}
            position={[lt.x, 6.2, lt.z]}
            color="#FFC870"
            intensity={timeOfDay === 'night' ? 92 : 38}
            distance={54}
            decay={1.8}
          />
        ))}

      {/* Entrance arch warm architectural glow at dusk/night */}
      {timeOfDay !== 'day' && (
        <pointLight
          position={[SITE_ANCHORS.archPos.x, 7.2, SITE_ANCHORS.archPos.z]}
          color="#FFC870"
          intensity={timeOfDay === 'night' ? 110 : 45}
          distance={46}
          decay={1.7}
        />
      )}

      {/* Sacred temple sanctuary glow */}
      {timeOfDay !== 'day' && (
        <pointLight
          position={[SITE_ANCHORS.templePos.x, 5.5, SITE_ANCHORS.templePos.z]}
          color="#FFA84D"
          intensity={timeOfDay === 'night' ? 150 : 65}
          distance={68}
          decay={1.7}
        />
      )}
    </>
  );
}

export function Scene3D({
  plots,
  timeOfDay,
  statusFilter,
  selectedPlotNumber,
  cameraRequest,
  onHoverPlot,
  onSelectPlot,
  onBackgroundClick,
}: Scene3DProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cancelGlideRef = useRef<() => void>(() => {});
  const [hoveredPlot, setHoveredPlot] = useState<string | null>(null);

  const statusMap = useMemo(
    () => new Map(plots.map((p) => [p.plotNumber, p.status])),
    [plots]
  );

  const soilTex = useMemo(
    () => createSoilTextures('#9B714E', '#704B2F', '#B68A62'),
    []
  );
  const soldTex = useMemo(
    () => createSoilTextures('#C23930', '#912019', '#D9534A'),
    []
  );

  useEffect(() => {
    return () => {
      soilTex.map.dispose();
      soilTex.bumpMap.dispose();
      soldTex.map.dispose();
      soldTex.bumpMap.dispose();
    };
  }, [soilTex, soldTex]);

  const handleOver = (e: ThreeEvent<PointerEvent>, geo: PlotGeometry) => {
    setHoveredPlot(geo.plotNumber);
    document.body.style.cursor = 'pointer';
    const st = statusMap.get(geo.plotNumber) ?? 'available';
    onHoverPlot({
      plotNumber: geo.plotNumber,
      sizeR: geo.sizeR,
      sizeSqFt: geo.sizeSqFt,
      sizeSqM: geo.sizeSqM,
      status: st,
      screenX: e.clientX,
      screenY: e.clientY,
    });
  };

  const handleMove = (e: ThreeEvent<PointerEvent>, geo: PlotGeometry) => {
    const st = statusMap.get(geo.plotNumber) ?? 'available';
    onHoverPlot({
      plotNumber: geo.plotNumber,
      sizeR: geo.sizeR,
      sizeSqFt: geo.sizeSqFt,
      sizeSqM: geo.sizeSqM,
      status: st,
      screenX: e.clientX,
      screenY: e.clientY,
    });
  };

  const handleOut = () => {
    setHoveredPlot(null);
    document.body.style.cursor = 'auto';
    onHoverPlot(null);
  };

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: PRESET_VIEWS.overview.pos, fov: 44, near: 0.5, far: 2200 }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: timeOfDay === 'night' ? 1.08 : 1.02,
        powerPreference: 'high-performance',
      }}
      className="h-full w-full touch-none select-none"
      onPointerMissed={() => onBackgroundClick()}
    >
      <LightingRig timeOfDay={timeOfDay} />
      <React.Suspense fallback={null}>
        <BlenderSiteModel timeOfDay={timeOfDay} />
      </React.Suspense>
      <EntranceArchSignboard timeOfDay={timeOfDay} />

      <group>
        {LOCKED_PLOTS.map((geo) => {
          const st = statusMap.get(geo.plotNumber) ?? 'available';
          const dimmed = statusFilter !== 'all' && statusFilter !== st;
          return (
            <PlotPad
              key={geo.plotNumber}
              geo={geo}
              status={st}
              isHovered={hoveredPlot === geo.plotNumber}
              isSelected={selectedPlotNumber === geo.plotNumber}
              dimmed={dimmed}
              soilTex={soilTex}
              soldTex={soldTex}
              onPointerOver={handleOver}
              onPointerMove={handleMove}
              onPointerOut={handleOut}
              onTap={(g) => onSelectPlot(g.plotNumber)}
            />
          );
        })}
      </group>

      {/* enableZoom=false so SmartZoomController owns exact zoom-to-cursor & mobile pinch-midpoint */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.07}
        enableZoom={false}
        enablePan
        screenSpacePanning={false}
        minDistance={10}
        maxDistance={540}
        maxPolarAngle={Math.PI * 0.482}
        minPolarAngle={0.08}
        touches={{
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.PAN,
        }}
      />
      <SmartZoomController
        controlsRef={controlsRef}
        onCancelGlide={() => cancelGlideRef.current()}
      />
      <CameraRig
        cameraRequest={cameraRequest}
        controlsRef={controlsRef}
        cancelRef={cancelGlideRef}
      />
    </Canvas>
  );
}

useGLTF.preload('/models/audambar_site.glb');
