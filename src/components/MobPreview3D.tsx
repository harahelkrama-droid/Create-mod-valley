import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RotateCcw, Play, Footprints, Swords, Eye } from "lucide-react";
import type { ModBlock, ModCreature, ModItem } from "../types/mod";
import { generatePartFaceCanvas, renderSpriteToCanvas } from "../utils/pixelArt";

export type PreviewTarget =
  | { type: "creature"; data: ModCreature }
  | { type: "item"; data: ModItem }
  | { type: "block"; data: ModBlock };

type AnimMode = "idle" | "walk" | "attack" | "spin";

interface MobPreview3DProps {
  target: PreviewTarget | null;
}

const isSoftwareGl = (() => {
  if (typeof document === "undefined") return false;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return true;
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

function createMinecraftGrassPedestal(): THREE.Group {
  const group = new THREE.Group();

  // Top grass block (2x2 blocks wide platform)
  const grassCanvas = document.createElement("canvas");
  grassCanvas.width = 16;
  grassCanvas.height = 16;
  const gCtx = grassCanvas.getContext("2d");
  if (gCtx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = Math.sin(x * 13.7 + y * 29.3) * 12;
        gCtx.fillStyle = `rgb(${Math.round(74 + n)}, ${Math.round(139 + n)}, ${Math.round(62 + n)})`;
        gCtx.fillRect(x, y, 1, 1);
      }
    }
  }
  const grassTex = new THREE.CanvasTexture(grassCanvas);
  grassTex.colorSpace = THREE.SRGBColorSpace;
  grassTex.magFilter = THREE.NearestFilter;
  grassTex.minFilter = THREE.NearestFilter;
  grassTex.wrapS = THREE.RepeatWrapping;
  grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(3, 3);

  const stoneCanvas = document.createElement("canvas");
  stoneCanvas.width = 16;
  stoneCanvas.height = 16;
  const sCtx = stoneCanvas.getContext("2d");
  if (sCtx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = Math.cos(x * 19.1 + y * 41.7) * 14;
        const v = Math.round(58 + n);
        sCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
        sCtx.fillRect(x, y, 1, 1);
      }
    }
  }
  const stoneTex = new THREE.CanvasTexture(stoneCanvas);
  stoneTex.colorSpace = THREE.SRGBColorSpace;
  stoneTex.magFilter = THREE.NearestFilter;
  stoneTex.minFilter = THREE.NearestFilter;
  stoneTex.wrapS = THREE.RepeatWrapping;
  stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(3, 1);

  const topMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.9,
    metalness: 0.05,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.85,
    metalness: 0.1,
  });

  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.28, 2.6),
    [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
  );
  slab.position.y = -0.14;
  slab.receiveShadow = true;
  group.add(slab);

  // Subtle rim frame
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.25,
  });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.12, 2.72), rimMat);
  rim.position.y = -0.24;
  rim.receiveShadow = true;
  group.add(rim);

  return group;
}

function buildCreatureGroup(
  creature: ModCreature,
  maxAniso: number
): { root: THREE.Group; roleMap: Map<string, THREE.Object3D[]> } {
  const root = new THREE.Group();
  const roleMap = new Map<string, THREE.Object3D[]>();
  const scaleFactor = (1 / 16) * (creature.scale || 1);

  // Determine lowest point so creature rests cleanly on y = 0
  let minY = Infinity;
  for (const part of creature.parts) {
    const bottom = part.position[1] - part.size[1] / 2;
    if (bottom < minY) minY = bottom;
  }
  const yOffset = Number.isFinite(minY) ? -minY : 0;

  for (const part of creature.parts) {
    const [w, h, d] = part.size;
    const [px, py, pz] = part.position;

    const frontCanvas = generatePartFaceCanvas(part, "front");
    const sideCanvas = generatePartFaceCanvas(part, "side");
    const topCanvas = generatePartFaceCanvas(part, "top");

    const makeTex = (canvas: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.anisotropy = maxAniso;
      return t;
    };

    const frontTex = makeTex(frontCanvas);
    const sideTex = makeTex(sideCanvas);
    const topTex = makeTex(topCanvas);

    const roughness = part.pattern === "armor" || part.pattern === "crystal" ? 0.32 : 0.78;
    const metalness = part.pattern === "armor" ? 0.55 : part.pattern === "crystal" ? 0.25 : 0.05;

    const makeMat = (map: THREE.Texture) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness,
        metalness,
        emissive: part.emissive ? new THREE.Color(part.eyeColor || part.accentColor) : new THREE.Color(0x000000),
        emissiveIntensity: part.emissive ? 0.55 : 0,
      });

    const sideMat = makeMat(sideTex);
    const topMat = makeMat(topTex);
    const frontMat = makeMat(frontTex);

    const geometry = new THREE.BoxGeometry(
      w * scaleFactor,
      h * scaleFactor,
      d * scaleFactor
    );
    const mesh = new THREE.Mesh(geometry, [
      sideMat,
      sideMat,
      topMat,
      topMat,
      frontMat,
      sideMat,
    ]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const pivot = new THREE.Group();
    pivot.position.set(
      px * scaleFactor,
      (py + yOffset) * scaleFactor,
      pz * scaleFactor
    );
    if (part.rotation) {
      pivot.rotation.set(
        THREE.MathUtils.degToRad(part.rotation[0] || 0),
        THREE.MathUtils.degToRad(part.rotation[1] || 0),
        THREE.MathUtils.degToRad(part.rotation[2] || 0)
      );
    }
    pivot.userData.basePos = pivot.position.clone();
    pivot.userData.baseRot = pivot.rotation.clone();
    pivot.add(mesh);
    root.add(pivot);

    const arr = roleMap.get(part.role) || [];
    arr.push(pivot);
    roleMap.set(part.role, arr);
  }

  return { root, roleMap };
}

function buildItemVoxelGroup(item: ModItem): THREE.Group {
  const group = new THREE.Group();
  const colorMap = new Map<string, string>();
  for (const p of item.sprite.palette || []) {
    colorMap.set(p.symbol, p.hex);
  }

  const voxelSize = 0.085;
  const geom = new THREE.BoxGeometry(voxelSize, voxelSize, voxelSize * 1.35);
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  for (let y = 0; y < 16; y++) {
    const row = item.sprite.rows[y] || "";
    for (let x = 0; x < 16; x++) {
      const sym = row[x] || ".";
      if (sym === "." || sym === " ") continue;
      const hex = colorMap.get(sym) || "#10B981";
      let mat = matCache.get(hex);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(hex),
          roughness: 0.45,
          metalness: 0.25,
        });
        matCache.set(hex, mat);
      }
      const voxel = new THREE.Mesh(geom, mat);
      voxel.position.set(
        (x - 7.5) * voxelSize,
        (15.5 - y) * voxelSize + 0.15,
        0
      );
      voxel.castShadow = true;
      voxel.receiveShadow = true;
      group.add(voxel);
    }
  }

  return group;
}

function buildBlockGroup(block: ModBlock, maxAniso: number): THREE.Group {
  const group = new THREE.Group();
  const canvas = renderSpriteToCanvas(block.sprite, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.anisotropy = maxAniso;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.72,
    metalness: 0.1,
    emissive: block.lightLevel > 0 ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: block.lightLevel > 0 ? tex : null,
    emissiveIntensity: block.lightLevel > 0 ? 0.35 : 0,
  });

  const cube = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat);
  cube.position.y = 0.55;
  cube.castShadow = true;
  cube.receiveShadow = true;
  group.add(cube);

  return group;
}

export function MobPreview3D({ target }: MobPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [animMode, setAnimMode] = useState<AnimMode>("idle");
  const animModeRef = useRef<AnimMode>("idle");
  const resetCamRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    animModeRef.current = animMode;
  }, [animMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1017);
    scene.fog = new THREE.FogExp2(0x0b1017, 0.065);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(2.3, 1.85, 3.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0x9ec5ff, 0x1e293b, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(3.5, 5.5, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 0.85);
    rimLight.position.set(-3.2, 2.4, -3.0);
    scene.add(rimLight);

    const pedestal = createMinecraftGrassPedestal();
    scene.add(pedestal);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.6;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();

    resetCamRef.current = () => {
      camera.position.set(2.3, 1.85, 3.1);
      controls.target.set(0, 0.95, 0);
      controls.update();
    };

    const subjectHolder = new THREE.Group();
    scene.add(subjectHolder);

    let roleMap = new Map<string, THREE.Object3D[]>();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    if (target?.type === "creature") {
      const built = buildCreatureGroup(target.data, maxAniso);
      subjectHolder.add(built.root);
      roleMap = built.roleMap;
    } else if (target?.type === "item") {
      subjectHolder.add(buildItemVoxelGroup(target.data));
    } else if (target?.type === "block") {
      subjectHolder.add(buildBlockGroup(target.data, maxAniso));
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.getElapsedTime();
      const mode = animModeRef.current;

      if (target?.type === "creature") {
        const swingSpeed = mode === "walk" ? 7 : mode === "attack" ? 10 : 2.2;
        const swingAmp = mode === "walk" ? 0.55 : mode === "attack" ? 0.85 : 0.08;

        roleMap.forEach((objs, role) => {
          objs.forEach((obj) => {
            const baseRot = obj.userData.baseRot as THREE.Euler;
            const basePos = obj.userData.basePos as THREE.Vector3;

            if (role === "head" || role === "hat" || role === "nose") {
              obj.rotation.y = baseRot.y + Math.sin(t * 1.4) * 0.12;
              obj.rotation.x = baseRot.x + Math.sin(t * 2.1) * 0.05;
            } else if (role === "leftArm") {
              obj.rotation.x =
                baseRot.x +
                (mode === "attack"
                  ? -Math.abs(Math.sin(t * swingSpeed)) * 1.3
                  : Math.sin(t * swingSpeed) * swingAmp);
            } else if (role === "rightArm") {
              obj.rotation.x =
                baseRot.x +
                (mode === "attack"
                  ? -Math.abs(Math.sin(t * swingSpeed)) * 1.3
                  : -Math.sin(t * swingSpeed) * swingAmp);
            } else if (role === "leftLeg") {
              obj.rotation.x = baseRot.x - Math.sin(t * swingSpeed) * (mode === "walk" ? 0.55 : 0.03);
            } else if (role === "rightLeg") {
              obj.rotation.x = baseRot.x + Math.sin(t * swingSpeed) * (mode === "walk" ? 0.55 : 0.03);
            } else if (role === "wingLeft") {
              obj.rotation.z = baseRot.z + Math.sin(t * 6) * 0.32;
            } else if (role === "wingRight") {
              obj.rotation.z = baseRot.z - Math.sin(t * 6) * 0.32;
            } else if (role === "tail") {
              obj.rotation.y = baseRot.y + Math.sin(t * 3.5) * 0.25;
            }

            if (mode === "idle") {
              obj.position.y = basePos.y + Math.sin(t * 2.2) * 0.012;
            } else {
              obj.position.y = basePos.y;
            }
          });
        });

        if (mode === "spin") {
          subjectHolder.rotation.y += dt * 1.1;
        }
      } else if (target) {
        subjectHolder.rotation.y += dt * (mode === "spin" ? 1.2 : 0.55);
        subjectHolder.position.y = Math.sin(t * 2.2) * 0.04;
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
      if (!container || disposed) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if ((m as THREE.MeshStandardMaterial).map) {
              (m as THREE.MeshStandardMaterial).map?.dispose();
            }
            m.dispose();
          });
        }
      });

      renderer.dispose();
    };
  }, [target]);

  return (
    <div className="relative w-full h-[420px] rounded-xl overflow-hidden border border-[#263244] bg-[#0B1017]">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Bottom control dock (solid/translucent rgba without backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#131922]/95 border border-[#263244]">
        <button
          type="button"
          onClick={() => setAnimMode("idle")}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            animMode === "idle"
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300 hover:bg-[#1E2736]"
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          Parado
        </button>
        <button
          type="button"
          onClick={() => setAnimMode("walk")}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            animMode === "walk"
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300 hover:bg-[#1E2736]"
          }`}
        >
          <Footprints className="w-3.5 h-3.5" />
          Andar
        </button>
        <button
          type="button"
          onClick={() => setAnimMode("attack")}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            animMode === "attack"
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300 hover:bg-[#1E2736]"
          }`}
        >
          <Swords className="w-3.5 h-3.5" />
          Atacar
        </button>
        <button
          type="button"
          onClick={() => setAnimMode("spin")}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            animMode === "spin"
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300 hover:bg-[#1E2736]"
          }`}
        >
          <Play className="w-3.5 h-3.5" />
          Girar 360°
        </button>
        <div className="w-px h-4 bg-[#263244] mx-0.5" />
        <button
          type="button"
          onClick={() => resetCamRef.current?.()}
          title="Resetar câmera"
          className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-slate-300 hover:bg-[#1E2736] transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Câmera
        </button>
      </div>
    </div>
  );
}
