import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment } from '@react-three/drei';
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
    pos: [-160, 155, -310],
    target: [5, 0, 5],
  },
  entrance: {
    pos: [
      SITE_ANCHORS.archPos.x - SITE_ANCHORS.north.tx * 28 - SITE_ANCHORS.north.nx * 9,
      9.5,
      SITE_ANCHORS.archPos.z - SITE_ANCHORS.north.tz * 28 - SITE_ANCHORS.north.nz * 9,
    ],
    target: [SITE_ANCHORS.archPos.x, 4.0, SITE_ANCHORS.archPos.z],
  },
  road: {
    pos: [
      SITE_ANCHORS.north.x + SITE_ANCHORS.north.tx * 35,
      14,
      SITE_ANCHORS.north.z + SITE_ANCHORS.north.tz * 35,
    ],
    target: [SITE_ANCHORS.mid.x, 1.5, SITE_ANCHORS.mid.z],
  },
  temple: {
    pos: [
      SITE_ANCHORS.templePos.x - 30,
      15.5,
      SITE_ANCHORS.templePos.z - 30,
    ],
    target: [SITE_ANCHORS.templePos.x, 5.5, SITE_ANCHORS.templePos.z],
  },
};

function createSoilTexture(baseHex: string, speckHexA: string, speckHexB: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.5 ? speckHexA : speckHexB;
    ctx.globalAlpha = 0.12 + rand() * 0.18;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  return tex;
}

function createPlotLabelTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '700 62px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(30, 18, 10, 0.55)';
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
  // Thin gold inner border
  ctx.strokeStyle = '#E5A84B';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 1004, 140);
  // Wordmark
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
  // Slight inset (0.14 m) so white Blender lining borders frame every plot gracefully!
  const cx = geo.center.x;
  const cz = geo.center.z;
  const pts = geo.corners.map((c) => {
    const dx = c.x - cx;
    const dz = c.z - cz;
    const len = Math.hypot(dx, dz) || 1;
    const shrink = 0.14;
    return [c.x - (dx / len) * shrink, 0.095, c.z - (dz / len) * shrink] as const;
  });

  const positions = new Float32Array([
    pts[0][0], pts[0][1], pts[0][2],
    pts[1][0], pts[1][1], pts[1][2],
    pts[2][0], pts[2][1], pts[2][2],
    pts[3][0], pts[3][1], pts[3][2],
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const indices = [0, 1, 2, 0, 2, 3];

  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  bg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bg.setIndex(indices);
  bg.computeVertexNormals();
  return bg;
}

function BlenderSiteModel({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const { scene } = useGLTF('/models/audambar_site.glb');

  useEffect(() => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const name = mesh.name || '';
        const isGround = name.includes('Ground') || name.includes('Farm') || name.includes('River');
        mesh.receiveShadow = true;
        mesh.castShadow = !isGround && !name.includes('Linings') && !name.includes('Dashes') && !name.includes('Road');

        // Boost warm glowing street light bulbs & arch lanterns at dusk/night!
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && (name.includes('Bulbs') || name.includes('Lantern'))) {
          mat.emissive = new THREE.Color('#FFD07A');
          mat.emissiveIntensity =
            timeOfDay === 'night' ? 4.8 : timeOfDay === 'golden' ? 2.6 : 0.35;
          mat.needsUpdate = true;
        }
        if (mat && name.includes('RiverWater')) {
          mat.roughness = timeOfDay === 'night' ? 0.1 : 0.16;
          mat.color.set(
            timeOfDay === 'night' ? '#122638' : timeOfDay === 'golden' ? '#2A4E5E' : '#26607A'
          );
          mat.needsUpdate = true;
        }
      }
    });
  }, [scene, timeOfDay]);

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
      {/* North-facing signboard (visible from 18m black main road) */}
      <mesh position={[0, 0, -0.78]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[6.2, 0.88]} />
        <meshStandardMaterial
          map={tex}
          roughness={0.35}
          emissive="#E5A84B"
          emissiveMap={tex}
          emissiveIntensity={timeOfDay === 'night' ? 0.85 : timeOfDay === 'golden' ? 0.45 : 0.12}
        />
      </mesh>
      {/* South-facing signboard (visible looking up the spine road) */}
      <mesh position={[0, 0, 0.78]}>
        <planeGeometry args={[6.2, 0.88]} />
        <meshStandardMaterial
          map={tex}
          roughness={0.35}
          emissive="#E5A84B"
          emissiveMap={tex}
          emissiveIntensity={timeOfDay === 'night' ? 0.85 : timeOfDay === 'golden' ? 0.45 : 0.12}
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
  soilTex: THREE.CanvasTexture;
  soldTex: THREE.CanvasTexture;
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
            // Distinguish clean tap from phone pinch/drag orbit!
            if (dist > 8) return;
          }
          onTap(geo);
        }}
      >
        <meshStandardMaterial
          map={isSold ? soldTex : soilTex}
          color={color}
          roughness={0.88}
          metalness={0.02}
          transparent={dimmed}
          opacity={dimmed ? 0.28 : 1}
          emissive={isSelected ? '#E5A84B' : isHovered ? (isSold ? '#FF6A5C' : '#D99B58') : '#000000'}
          emissiveIntensity={isSelected ? 0.36 : isHovered ? 0.24 : 0}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Lightweight crisp ground decal for plot number */}
      <mesh
        position={[geo.center.x, 0.135, geo.center.z]}
        rotation={[-Math.PI / 2, 0, -geo.roadAngleRad + Math.PI / 2]}
      >
        <planeGeometry args={[5.4, 5.4]} />
        <meshBasicMaterial
          map={labelTex}
          transparent
          opacity={dimmed ? 0.2 : 0.92}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
});

function CameraRig({
  cameraRequest,
  controlsRef,
}: {
  cameraRequest: Scene3DProps['cameraRequest'];
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const goalPos = useRef<THREE.Vector3 | null>(null);
  const goalTarget = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (!cameraRequest) return;
    if (cameraRequest.key === 'plot' && cameraRequest.plotNumber) {
      const g = PLOT_BY_NUMBER.get(cameraRequest.plotNumber);
      if (g) {
        goalTarget.current = new THREE.Vector3(g.center.x, 0.5, g.center.z);
        const sideSign = g.column === 'east' ? -1 : 1;
        goalPos.current = new THREE.Vector3(
          g.center.x + sideSign * 28,
          28,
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

  // Cancel camera glide immediately when user touches/drags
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
    // When jumping across the full 500m corridor, move quickly so preset arrives crisply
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
        bg: '#0E1726',
        fog: '#132035',
        ambient: 0.25,
        hemiSky: '#3A507B',
        hemiGround: '#1E1812',
        hemiInt: 0.45,
        sunColor: '#9CB8E6',
        sunInt: 0.45,
        sunPos: [-90, 110, -80] as [number, number, number],
      };
    }
    if (timeOfDay === 'golden') {
      return {
        bg: '#E8A874',
        fog: '#E4B288',
        ambient: 0.35,
        hemiSky: '#FFD29E',
        hemiGround: '#5A402A',
        hemiInt: 0.72,
        sunColor: '#FFB36B',
        sunInt: 2.2,
        sunPos: [-210, 62, 120] as [number, number, number],
      };
    }
    return {
      bg: '#C8DFF2',
      fog: '#DCEAF5',
      ambient: 0.42,
      hemiSky: '#E6F2FF',
      hemiGround: '#7C654C',
      hemiInt: 0.85,
      sunColor: '#FFF3DA',
      sunInt: 2.55,
      sunPos: [140, 220, -140] as [number, number, number],
    };
  }, [timeOfDay]);

  return (
    <>
      <color attach="background" args={[cfg.bg]} />
      <fog attach="fog" args={[cfg.fog, 280, 960]} />
      <ambientLight intensity={cfg.ambient} />
      <hemisphereLight args={[cfg.hemiSky, cfg.hemiGround, cfg.hemiInt]} />
      <directionalLight
        position={cfg.sunPos}
        intensity={cfg.sunInt}
        color={cfg.sunColor}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-280}
        shadow-camera-right={280}
        shadow-camera-top={320}
        shadow-camera-bottom={-320}
        shadow-camera-near={10}
        shadow-camera-far={720}
        shadow-bias={-0.0005}
      />
      <Environment preset={timeOfDay === 'night' ? 'night' : timeOfDay === 'golden' ? 'sunset' : 'park'} />

      {/* Warm street lamp glow pools active in Golden-Hour & Night modes */}
      {timeOfDay !== 'day' &&
        STREET_LIGHT_ANCHORS.filter((_, idx) => idx % 2 === 0).map((lt, idx) => (
          <pointLight
            key={idx}
            position={[lt.x, 6.2, lt.z]}
            color="#FFC870"
            intensity={timeOfDay === 'night' ? 90 : 38}
            distance={52}
            decay={1.8}
          />
        ))}

      {/* Warm sacred temple sanctuary glow */}
      {timeOfDay !== 'day' && (
        <pointLight
          position={[SITE_ANCHORS.templePos.x, 5.5, SITE_ANCHORS.templePos.z]}
          color="#FFA84D"
          intensity={timeOfDay === 'night' ? 140 : 60}
          distance={65}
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
  const [hoveredPlot, setHoveredPlot] = useState<string | null>(null);

  const statusMap = useMemo(
    () => new Map(plots.map((p) => [p.plotNumber, p.status])),
    [plots]
  );

  const soilTex = useMemo(
    () => createSoilTexture('#9B714E', '#754F32', '#B58962'),
    []
  );
  const soldTex = useMemo(
    () => createSoilTexture('#C23930', '#96221B', '#D85147'),
    []
  );

  useEffect(() => {
    return () => {
      soilTex.dispose();
      soldTex.dispose();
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
      camera={{ position: PRESET_VIEWS.overview.pos, fov: 44, near: 0.5, far: 1800 }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: timeOfDay === 'night' ? 1.05 : 1.08,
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

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.07}
        minDistance={12}
        maxDistance={520}
        maxPolarAngle={Math.PI * 0.482}
        minPolarAngle={0.08}
        touches={{
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_PAN,
        }}
      />
      <CameraRig cameraRequest={cameraRequest} controlsRef={controlsRef} />
    </Canvas>
  );
}

useGLTF.preload('/models/audambar_site.glb');
