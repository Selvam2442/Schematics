import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Box,
  Crosshair,
  Eye,
  EyeOff,
  Grid3X3,
  Layers,
  RotateCcw,
  Sparkles,
  Trash2,
  ArrowLeftRight,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { getBlockMeta } from '../core/blockCatalog';
import { isAirBlock } from '../core/blockStates';
import { voxelIndex } from '../core/schematicParser';
import { useSchematicStore } from '../store/schematicStore';

function createVoxelTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base neutral white so vertex/instanceColor multiplies cleanly
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, size, size);

  // Subtle Minecraft 16x16 pixel grain
  const cell = size / 16;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const shade = Math.floor(236 + (rand() - 0.5) * 28);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  // Subtle dark bevel border on each block face so adjacent same-color blocks read crisply
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface BuiltMeshes {
  group: THREE.Group;
  pickTargets: THREE.InstancedMesh[];
  instanceLookup: Map<THREE.InstancedMesh, Int32Array>;
  visibleVoxelCount: number;
  totalNonAirInView: number;
  culledCount: number;
}

interface SchematicViewer3DProps {
  compact?: boolean;
  heightClass?: string;
}

export function SchematicViewer3D({
  compact = false,
  heightClass = 'h-[540px]',
}: SchematicViewer3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const schematic = useSchematicStore((s) => s.schematic);
  const currentBlocks = useSchematicStore((s) => s.currentBlocks);
  const currentPalette = useSchematicStore((s) => s.currentPalette);
  const revision = useSchematicStore((s) => s.revision);
  const stats = useSchematicStore((s) => s.stats);
  const originalStats = useSchematicStore((s) => s.originalStats);
  const previewMode = useSchematicStore((s) => s.previewMode);
  const setPreviewMode = useSchematicStore((s) => s.setPreviewMode);
  const highlightedBlockIds = useSchematicStore((s) => s.highlightedBlockIds);
  const toggleHighlightBlock = useSchematicStore((s) => s.toggleHighlightBlock);
  const clearHighlights = useSchematicStore((s) => s.clearHighlights);
  const selectedVoxel = useSchematicStore((s) => s.selectedVoxel);
  const setSelectedVoxel = useSchematicStore((s) => s.setSelectedVoxel);
  const hiddenLayers = useSchematicStore((s) => s.hiddenLayers);
  const toggleLayerVisibility = useSchematicStore((s) => s.toggleLayerVisibility);
  const setHiddenLayers = useSchematicStore((s) => s.setHiddenLayers);
  const layerRange = useSchematicStore((s) => s.layerRange);
  const setLayerRange = useSchematicStore((s) => s.setLayerRange);
  const removeBlockTypes = useSchematicStore((s) => s.removeBlockTypes);
  const setActiveSection = useSchematicStore((s) => s.setActiveSection);
  const setQuickReplaceSource = useSchematicStore((s) => s.setQuickReplaceSource);
  const settings = useSchematicStore((s) => s.settings);

  const [showGrid, setShowGrid] = useState(settings.showGridByDefault);
  const [showOutlines, setShowOutlines] = useState(settings.enableVoxelOutlines);
  const [showLayerPanel, setShowLayerPanel] = useState(false);
  const [singleLayerMode, setSingleLayerMode] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<{
    x: number;
    y: number;
    z: number;
    name: string;
    id: string;
  } | null>(null);
  const [meshStats, setMeshStats] = useState({ visible: 0, culled: 0, total: 0 });
  const [outlineWarning, setOutlineWarning] = useState(false);

  // Refs to live Three.js objects
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const voxelsGroupRef = useRef<THREE.Group | null>(null);
  const builtRef = useRef<BuiltMeshes | null>(null);
  const selectionBoxRef = useRef<THREE.LineSegments | null>(null);
  const hoverBoxRef = useRef<THREE.LineSegments | null>(null);
  const voxelTexRef = useRef<THREE.CanvasTexture | null>(null);
  const hasCenteredRef = useRef<string | null>(null);

  // Active data based on Before / After toggle
  const activeBlocks =
    previewMode === 'before' ? schematic?.blocks ?? null : currentBlocks;
  const activePalette =
    previewMode === 'before' ? schematic?.palette ?? [] : currentPalette;
  const activeStats = previewMode === 'before' ? originalStats : stats;

  const hiddenLayerSet = useMemo(() => new Set(hiddenLayers), [hiddenLayers]);
  const highlightSet = useMemo(() => new Set(highlightedBlockIds), [highlightedBlockIds]);

  const moveCameraPreset = (preset: 'iso' | 'front' | 'side' | 'top' | 'reset') => {
    if (!schematic || !cameraRef.current || !controlsRef.current) return;
    const { width, height, length } = schematic.metadata;
    const maxDim = Math.max(width, height, length, 8);
    const dist = maxDim * 1.65;
    const target = new THREE.Vector3(0, height * 0.42, 0);
    const cam = cameraRef.current;

    if (preset === 'iso' || preset === 'reset') {
      cam.position.set(dist * 0.78, height * 0.55 + dist * 0.55, dist * 0.78);
    } else if (preset === 'front') {
      cam.position.set(0, height * 0.5, dist * 1.15);
    } else if (preset === 'side') {
      cam.position.set(dist * 1.15, height * 0.5, 0);
    } else if (preset === 'top') {
      cam.position.set(0.01, height + dist * 1.1, 0.01);
    }
    controlsRef.current.target.copy(target);
    controlsRef.current.update();
  };

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d14');
    scene.fog = new THREE.Fog('#090d14', 120, 460);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(28, 24, 28);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 420;
    controls.minDistance = 2;

    // 3-point balanced studio lighting for clear voxel readability
    const hemi = new THREE.HemisphereLight('#d8e9ff', '#262b38', 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff8eb', 1.35);
    sun.position.set(45, 75, 55);
    scene.add(sun);

    const fill = new THREE.DirectionalLight('#7dd3fc', 0.45);
    fill.position.set(-50, 28, -45);
    scene.add(fill);

    // Subtle ground grid
    const grid = new THREE.GridHelper(64, 64, '#10b981', '#1e293b');
    grid.position.y = -0.02;
    (grid.material as THREE.Material).opacity = 0.45;
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);

    const voxelsGroup = new THREE.Group();
    scene.add(voxelsGroup);

    // Selection & hover outline boxes
    const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03));
    const selBox = new THREE.LineSegments(
      boxEdges,
      new THREE.LineBasicMaterial({ color: '#10b981', linewidth: 2 })
    );
    selBox.visible = false;
    scene.add(selBox);

    const hovEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    const hovBox = new THREE.LineSegments(
      hovEdges,
      new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.75 })
    );
    hovBox.visible = false;
    scene.add(hovBox);

    const tex = createVoxelTexture();

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    gridRef.current = grid;
    voxelsGroupRef.current = voxelsGroup;
    selectionBoxRef.current = selBox;
    hoverBoxRef.current = hovBox;
    voxelTexRef.current = tex;

    // ResizeObserver for responsive container
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Animation loop
    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      tex.dispose();
      boxEdges.dispose();
      hovEdges.dispose();
      (selBox.material as THREE.Material).dispose();
      (hovBox.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update grid visibility
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Rebuild instanced voxel meshes whenever data, revision, layers, highlights, or outline toggle change
  useEffect(() => {
    const group = voxelsGroupRef.current;
    const tex = voxelTexRef.current;
    if (!group || !tex || !schematic || !activeBlocks) return;

    // Dispose previous meshes
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.InstancedMesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      } else if (child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }

    const { width, height, length } = schematic.metadata;
    const cx = width / 2;
    const cz = length / 2;

    // Update grid size nicely to schematic footprint
    if (gridRef.current && sceneRef.current) {
      sceneRef.current.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      const gridSize = Math.max(width, length, 16) + 12;
      const evenGrid = Math.ceil(gridSize / 2) * 2;
      const newGrid = new THREE.GridHelper(evenGrid, evenGrid, '#10b981', '#1b2433');
      newGrid.position.y = -0.02;
      (newGrid.material as THREE.Material).opacity = 0.42;
      (newGrid.material as THREE.Material).transparent = true;
      newGrid.visible = showGrid;
      sceneRef.current.add(newGrid);
      gridRef.current = newGrid;
    }

    // Precompute palette metadata
    const palMeta = activePalette.map((p) => {
      const meta = getBlockMeta(p.blockId);
      const air = isAirBlock(p.blockId);
      return {
        air,
        color: new THREE.Color(meta.color),
        transparent: meta.transparent,
        emissive: meta.emissive,
        opacity: meta.opacity,
        shape: meta.shape,
        highlighted: highlightSet.has(p.blockId),
      };
    });

    const isLayerVisible = (y: number) => {
      if (hiddenLayerSet.has(y)) return false;
      if (singleLayerMode) return y === layerRange[1];
      return y >= layerRange[0] && y <= layerRange[1];
    };

    const isOpaqueAt = (x: number, y: number, z: number): boolean => {
      if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= length) return false;
      if (!isLayerVisible(y)) return false;
      const pid = activeBlocks[voxelIndex(x, y, z, width, length)];
      const m = palMeta[pid];
      return !m.air && !m.transparent && m.shape === 'cube';
    };

    // Bucket voxel indices
    const opaqueList: number[] = [];
    const translucentList: number[] = [];
    const emissiveList: number[] = [];
    const highlightList: number[] = [];

    let totalNonAirInView = 0;
    let culledCount = 0;

    for (let y = 0; y < height; y++) {
      if (!isLayerVisible(y)) continue;
      for (let z = 0; z < length; z++) {
        for (let x = 0; x < width; x++) {
          const idx = voxelIndex(x, y, z, width, length);
          const pid = activeBlocks[idx];
          const m = palMeta[pid];
          if (!m || m.air) continue;

          totalNonAirInView++;

          // Cull opaque interior cubes surrounded on all 6 faces
          const canCull = !m.transparent && m.shape === 'cube' && !m.highlighted;
          if (
            canCull &&
            isOpaqueAt(x + 1, y, z) &&
            isOpaqueAt(x - 1, y, z) &&
            isOpaqueAt(x, y + 1, z) &&
            isOpaqueAt(x, y - 1, z) &&
            isOpaqueAt(x, y, z + 1) &&
            isOpaqueAt(x, y, z - 1)
          ) {
            culledCount++;
            continue;
          }

          if (m.highlighted) {
            highlightList.push(idx);
          } else if (m.emissive) {
            emissiveList.push(idx);
          } else if (m.transparent) {
            translucentList.push(idx);
          } else {
            opaqueList.push(idx);
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    const pickTargets: THREE.InstancedMesh[] = [];
    const instanceLookup = new Map<THREE.InstancedMesh, Int32Array>();
    const layerArea = width * length;

    const buildInstancedLayer = (
      indices: number[],
      material: THREE.Material,
      dimWhenHighlighting: boolean,
      isHighlightLayer = false
    ) => {
      if (indices.length === 0) return;
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mesh = new THREE.InstancedMesh(geo, material, indices.length);
      const lookup = new Int32Array(indices.length);
      const dimColor = new THREE.Color('#1f2937');
      const tmpColor = new THREE.Color();
      const hasAnyHighlight = highlightSet.size > 0;

      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        const y = Math.floor(idx / layerArea);
        const rem = idx - y * layerArea;
        const z = Math.floor(rem / width);
        const x = rem - z * width;

        const pid = activeBlocks[idx];
        const m = palMeta[pid];
        const entry = activePalette[pid];

        let sy = 1;
        let sx = 1;
        let sz = 1;
        let oy = 0;

        if (m.shape === 'slab') {
          sy = 0.5;
          oy = entry.properties?.type === 'top' ? 0.25 : -0.25;
        } else if (m.shape === 'carpet') {
          sy = 0.14;
          oy = -0.43;
        } else if (m.shape === 'torch') {
          sx = 0.22;
          sz = 0.22;
          sy = 0.65;
          oy = -0.175;
        } else if (m.shape === 'fence') {
          sx = 0.34;
          sz = 0.34;
        } else if (m.shape === 'pane') {
          sx = 0.85;
          sz = 0.18;
        } else if (m.shape === 'cross') {
          sx = 0.62;
          sz = 0.62;
          sy = 0.72;
          oy = -0.14;
        }

        dummy.position.set(x - cx + 0.5, y + 0.5 + oy, z - cz + 0.5);
        dummy.scale.set(
          isHighlightLayer ? sx * 1.02 : sx,
          isHighlightLayer ? sy * 1.02 : sy,
          isHighlightLayer ? sz * 1.02 : sz
        );
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        if (isHighlightLayer) {
          tmpColor.set('#06f5d5').lerp(m.color, 0.22);
        } else if (dimWhenHighlighting && hasAnyHighlight) {
          tmpColor.copy(m.color).lerp(dimColor, 0.72);
        } else {
          tmpColor.copy(m.color);
        }
        mesh.setColorAt(i, tmpColor);
        lookup[i] = idx;
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();

      group.add(mesh);
      pickTargets.push(mesh);
      instanceLookup.set(mesh, lookup);
    };

    const hasHighlights = highlightSet.size > 0;

    buildInstancedLayer(
      opaqueList,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.86,
        metalness: 0.04,
      }),
      hasHighlights
    );

    buildInstancedLayer(
      emissiveList,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.45,
        metalness: 0.08,
        emissive: new THREE.Color('#2a2416'),
        emissiveIntensity: 0.6,
      }),
      hasHighlights
    );

    buildInstancedLayer(
      translucentList,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.18,
        metalness: 0.05,
        transparent: true,
        opacity: hasHighlights ? 0.2 : 0.48,
        depthWrite: false,
      }),
      hasHighlights
    );

    buildInstancedLayer(
      highlightList,
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: new THREE.Color('#10b981'),
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.1,
      }),
      false,
      true
    );

    const visibleVoxelCount =
      opaqueList.length + emissiveList.length + translucentList.length + highlightList.length;

    // Optional global block outline lines (capped at 20,000 visible blocks for smooth FPS)
    let hitOutlineCap = false;
    if (showOutlines) {
      if (visibleVoxelCount <= 20000) {
        const allVis = [...opaqueList, ...emissiveList, ...highlightList];
        const verts = new Float32Array(allVis.length * 24 * 3);
        let ptr = 0;
        const h = 0.502;
        const edgePairs = [
          [-h, -h, -h, h, -h, -h],
          [h, -h, -h, h, -h, h],
          [h, -h, h, -h, -h, h],
          [-h, -h, h, -h, -h, -h],
          [-h, h, -h, h, h, -h],
          [h, h, -h, h, h, h],
          [h, h, h, -h, h, h],
          [-h, h, h, -h, h, -h],
          [-h, -h, -h, -h, h, -h],
          [h, -h, -h, h, h, -h],
          [h, -h, h, h, h, h],
          [-h, -h, h, -h, h, h],
        ];
        for (let i = 0; i < allVis.length; i++) {
          const idx = allVis[i];
          const y = Math.floor(idx / layerArea);
          const rem = idx - y * layerArea;
          const z = Math.floor(rem / width);
          const x = rem - z * width;
          const px = x - cx + 0.5;
          const py = y + 0.5;
          const pz = z - cz + 0.5;
          for (let e = 0; e < 12; e++) {
            const ep = edgePairs[e];
            verts[ptr++] = px + ep[0];
            verts[ptr++] = py + ep[1];
            verts[ptr++] = pz + ep[2];
            verts[ptr++] = px + ep[3];
            verts[ptr++] = py + ep[4];
            verts[ptr++] = pz + ep[5];
          }
        }
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        const lineMat = new THREE.LineBasicMaterial({
          color: '#0b0f17',
          transparent: true,
          opacity: 0.45,
        });
        group.add(new THREE.LineSegments(lineGeo, lineMat));
      } else {
        hitOutlineCap = true;
      }
    }

    setOutlineWarning(hitOutlineCap);
    setMeshStats({ visible: visibleVoxelCount, culled: culledCount, total: totalNonAirInView });

    builtRef.current = {
      group,
      pickTargets,
      instanceLookup,
      visibleVoxelCount,
      totalNonAirInView,
      culledCount,
    };

    // Auto-frame camera when a new schematic is loaded
    if (hasCenteredRef.current !== schematic.fileName + schematic.fileSize) {
      hasCenteredRef.current = schematic.fileName + schematic.fileSize;
      moveCameraPreset('iso');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    schematic,
    activeBlocks,
    activePalette,
    revision,
    previewMode,
    highlightSet,
    hiddenLayerSet,
    layerRange,
    singleLayerMode,
    showOutlines,
    showGrid,
  ]);

  // Position selection outline box
  useEffect(() => {
    const selBox = selectionBoxRef.current;
    if (!selBox) return;
    if (!selectedVoxel || !schematic) {
      selBox.visible = false;
      return;
    }
    const { width, length } = schematic.metadata;
    selBox.position.set(
      selectedVoxel.x - width / 2 + 0.5,
      selectedVoxel.y + 0.5,
      selectedVoxel.z - length / 2 + 0.5
    );
    selBox.visible = true;
  }, [selectedVoxel, schematic]);

  // Pointer picking (distinguish click vs orbit drag)
  const pointerDownPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const mouse = useMemo(() => new THREE.Vector2(), []);

  const pickVoxelAtEvent = (ev: React.PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    const camera = cameraRef.current;
    const built = builtRef.current;
    if (!container || !camera || !built || !schematic || !activeBlocks) return null;

    const rect = container.getBoundingClientRect();
    mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    const hits = raycaster.intersectObjects(built.pickTargets, false);
    if (hits.length === 0) return null;
    const hit = hits[0];
    if (hit.instanceId === undefined) return null;
    const mesh = hit.object as THREE.InstancedMesh;
    const lookup = built.instanceLookup.get(mesh);
    if (!lookup) return null;
    const vIdx = lookup[hit.instanceId];
    const { width, length } = schematic.metadata;
    const layerArea = width * length;
    const y = Math.floor(vIdx / layerArea);
    const rem = vIdx - y * layerArea;
    const z = Math.floor(rem / width);
    const x = rem - z * width;
    const pid = activeBlocks[vIdx];
    const entry = activePalette[pid];
    return { x, y, z, vIdx, pid, entry };
  };

  const handlePointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const hit = pickVoxelAtEvent(ev);
    const hov = hoverBoxRef.current;
    if (!hit || !schematic) {
      setHoveredInfo(null);
      if (hov) hov.visible = false;
      return;
    }
    const meta = getBlockMeta(hit.entry.blockId);
    setHoveredInfo({
      x: hit.x,
      y: hit.y,
      z: hit.z,
      name: meta.name,
      id: hit.entry.blockId,
    });
    if (hov) {
      hov.position.set(
        hit.x - schematic.metadata.width / 2 + 0.5,
        hit.y + 0.5,
        hit.z - schematic.metadata.length / 2 + 0.5
      );
      hov.visible = true;
    }
  };

  const handlePointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPos.current = { x: ev.clientX, y: ev.clientY };
  };

  const handlePointerUp = (ev: React.PointerEvent<HTMLDivElement>) => {
    const dx = ev.clientX - pointerDownPos.current.x;
    const dy = ev.clientY - pointerDownPos.current.y;
    if (Math.hypot(dx, dy) > 5) return; // was drag/orbit

    const hit = pickVoxelAtEvent(ev);
    if (!hit) {
      setSelectedVoxel(null);
      return;
    }
    const mat = activeStats?.materials.find((m) => m.blockId === hit.entry.blockId);
    setSelectedVoxel({
      x: hit.x,
      y: hit.y,
      z: hit.z,
      voxelIndex: hit.vIdx,
      paletteIndex: hit.pid,
      entry: hit.entry,
      countInSchematic: mat?.quantity ?? 0,
    });
  };

  if (!schematic) {
    return (
      <div
        className={`flex ${heightClass} items-center justify-center rounded-2xl border border-slate-800/80 bg-[#0c1018] text-slate-500`}
      >
        <div className="text-center">
          <Box className="mx-auto mb-3 h-10 w-10 text-slate-700" />
          <p className="text-sm font-medium">Upload a schematic to preview it in 3D</p>
        </div>
      </div>
    );
  }

  const maxY = Math.max(0, schematic.metadata.height - 1);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#090d14] shadow-2xl ${heightClass}`}
    >
      {/* WebGL Canvas Host */}
      <div
        ref={containerRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          setHoveredInfo(null);
          if (hoverBoxRef.current) hoverBoxRef.current.visible = false;
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      />

      {/* Top Left: Mode & Camera Presets */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/90 bg-[#0c111a]/90 p-1 backdrop-blur-md">
          {(['iso', 'front', 'side', 'top'] as const).map((p) => (
            <button
              key={p}
              onClick={() => moveCameraPreset(p)}
              className="rounded-lg px-2.5 py-1 text-xs font-medium capitalize text-slate-300 transition hover:bg-slate-800 hover:text-emerald-300"
            >
              {p === 'iso' ? 'Isometric' : p}
            </button>
          ))}
          <div className="mx-0.5 h-4 w-px bg-slate-700" />
          <button
            onClick={() => moveCameraPreset('reset')}
            title="Reset Camera"
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-emerald-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle Grid"
            className={`rounded-lg p-1.5 transition ${
              showGrid
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowOutlines((v) => !v)}
            title="Toggle Block Outlines"
            className={`rounded-lg p-1.5 transition ${
              showOutlines
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowLayerPanel((v) => !v)}
            title="Layer Controls"
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${
              showLayerPanel || hiddenLayers.length > 0 || layerRange[1] < maxY || layerRange[0] > 0
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Layers</span>
          </button>
        </div>

        {/* Before / After Toggle */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-800/90 bg-[#0c111a]/90 p-1 backdrop-blur-md">
          <button
            onClick={() => setPreviewMode('before')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              previewMode === 'before'
                ? 'bg-amber-500/25 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Before
          </button>
          <button
            onClick={() => setPreviewMode('after')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              previewMode === 'after'
                ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            After
          </button>
        </div>
      </div>

      {/* Layer Panel Dropdown */}
      {showLayerPanel && (
        <div className="absolute top-14 left-3 z-20 w-64 rounded-xl border border-slate-700/80 bg-[#0c111a]/95 p-3 shadow-xl backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Layer Inspector (Y: 0–{maxY})
            </span>
            <button
              onClick={() => setShowLayerPanel(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{singleLayerMode ? 'Active Slice Y' : 'Max Visible Y'}</span>
              <span className="font-mono text-emerald-300">{layerRange[1]}</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxY}
              value={layerRange[1]}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLayerRange([Math.min(layerRange[0], v), v]);
              }}
              className="w-full accent-emerald-500"
            />

            {!singleLayerMode && (
              <>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Min Visible Y</span>
                  <span className="font-mono text-cyan-300">{layerRange[0]}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxY}
                  value={layerRange[0]}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setLayerRange([v, Math.max(layerRange[1], v)]);
                  }}
                  className="w-full accent-cyan-500"
                />
              </>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                onClick={() => setSingleLayerMode((v) => !v)}
                className={`flex-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  singleLayerMode
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {singleLayerMode ? 'Single Layer: ON' : 'Single Layer Mode'}
              </button>
              <button
                onClick={() => {
                  setHiddenLayers([]);
                  setLayerRange([0, maxY]);
                  setSingleLayerMode(false);
                }}
                className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
              >
                Show All
              </button>
            </div>
          </div>

          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
            {Array.from({ length: schematic.metadata.height }, (_, i) => maxY - i).map((y) => {
              const hidden = hiddenLayerSet.has(y);
              return (
                <button
                  key={y}
                  onClick={() => toggleLayerVisibility(y)}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-xs transition ${
                    hidden
                      ? 'bg-slate-900/60 text-slate-500'
                      : 'bg-slate-800/40 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono">Layer Y = {y}</span>
                  {hidden ? (
                    <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Highlight Pill */}
      {highlightedBlockIds.length > 0 && (
        <div className="absolute top-14 right-3 flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/80 px-3 py-1.5 text-xs text-cyan-200 backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>
            Highlighting {highlightedBlockIds.length} block type
            {highlightedBlockIds.length > 1 ? 's' : ''}
          </span>
          <button
            onClick={clearHighlights}
            className="rounded p-0.5 text-cyan-300 hover:bg-cyan-500/20"
            title="Clear highlight"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selected Voxel Inspector Card */}
      {selectedVoxel && !compact && (
        <div className="absolute bottom-12 right-3 z-20 w-72 rounded-xl border border-emerald-500/40 bg-[#0c111a]/95 p-3.5 shadow-2xl backdrop-blur-md">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="h-5 w-5 shrink-0 rounded border border-white/20"
                style={{ backgroundColor: getBlockMeta(selectedVoxel.entry.blockId).color }}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {getBlockMeta(selectedVoxel.entry.blockId).name}
                </p>
                <p className="truncate font-mono text-[10px] text-slate-400">
                  {selectedVoxel.entry.blockId}
                </p>
              </div>
            </div>
            <button
              onClick={() => setSelectedVoxel(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-2.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-900/80 p-2 font-mono text-[11px]">
            <div>
              <span className="text-slate-500">X </span>
              <span className="text-emerald-300">{selectedVoxel.x}</span>
            </div>
            <div>
              <span className="text-slate-500">Y </span>
              <span className="text-cyan-300">{selectedVoxel.y}</span>
            </div>
            <div>
              <span className="text-slate-500">Z </span>
              <span className="text-amber-300">{selectedVoxel.z}</span>
            </div>
          </div>

          <div className="mb-3 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Category</span>
              <span className="text-slate-200">
                {getBlockMeta(selectedVoxel.entry.blockId).category}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Count in build</span>
              <span className="font-mono font-semibold text-emerald-300">
                {selectedVoxel.countInSchematic.toLocaleString()}
              </span>
            </div>
            {Object.keys(selectedVoxel.entry.properties).length > 0 && (
              <div className="mt-1.5 rounded-lg bg-slate-900/70 p-2">
                <p className="mb-1 text-[10px] font-semibold uppercase text-slate-500">
                  Block States
                </p>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(selectedVoxel.entry.properties).map(([k, v]) => (
                    <span
                      key={k}
                      className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200"
                    >
                      {k}={v}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {previewMode === 'after' && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => toggleHighlightBlock(selectedVoxel.entry.blockId)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  highlightSet.has(selectedVoxel.entry.blockId)
                    ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-slate-800/60 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                Highlight
              </button>
              <button
                onClick={() => {
                  setQuickReplaceSource(selectedVoxel.entry.blockId);
                  setActiveSection('replacer');
                }}
                className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/60 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
              >
                <ArrowLeftRight className="h-3 w-3" />
                Replace
              </button>
              <button
                onClick={() => removeBlockTypes([selectedVoxel.entry.blockId])}
                className="flex items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2 py-1.5 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/25"
              >
                <Trash2 className="h-3 w-3" />
                Remove
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom HUD Bar */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 rounded-lg border border-slate-800/90 bg-[#0c111a]/88 px-2.5 py-1 font-mono text-slate-300 backdrop-blur-md">
          {hoveredInfo ? (
            <>
              <Crosshair className="h-3 w-3 text-cyan-400" />
              <span className="text-slate-400">
                X:<b className="text-white">{hoveredInfo.x}</b> Y:
                <b className="text-white">{hoveredInfo.y}</b> Z:
                <b className="text-white">{hoveredInfo.z}</b>
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-emerald-300">{hoveredInfo.name}</span>
            </>
          ) : (
            <span className="text-slate-400">
              Click any block to inspect · Drag to orbit · Scroll to zoom · Right-drag to pan
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-800/90 bg-[#0c111a]/88 px-2.5 py-1 font-mono text-slate-400 backdrop-blur-md">
          {outlineWarning && (
            <span className="text-amber-400">Outlines capped (&gt;20k)</span>
          )}
          <span>
            Rendered <b className="text-emerald-300">{meshStats.visible.toLocaleString()}</b>
            {meshStats.culled > 0 && (
              <> · Culled <b className="text-slate-300">{meshStats.culled.toLocaleString()}</b></>
            )}
          </span>
          <span className="text-slate-700">|</span>
          <span>
            {previewMode === 'before' ? (
              <b className="text-amber-300">ORIGINAL</b>
            ) : (
              <b className="text-emerald-300">EDITED</b>
            )}
          </span>
          {singleLayerMode ? (
            <span className="text-cyan-300">Y={layerRange[1]}</span>
          ) : (
            <span className="flex items-center gap-0.5 text-slate-300">
              <ChevronDown className="h-3 w-3" />
              {layerRange[0]}–{layerRange[1]}
              <ChevronUp className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
