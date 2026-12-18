import type { CreaturePartSpec, ModCreature, PixelSprite } from "../types/mod";

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || "#888888").replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "8").slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeColor(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `rgb(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)})`;
}

function deterministicNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

export function renderSpriteToCanvas(sprite: PixelSprite, scale = 1): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 16 * scale;
  canvas.height = 16 * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const colorMap = new Map<string, string>();
  for (const entry of sprite.palette || []) {
    if (entry.symbol && entry.hex) {
      colorMap.set(entry.symbol, entry.hex);
    }
  }

  for (let y = 0; y < 16; y++) {
    const row = sprite.rows?.[y] ?? "................";
    for (let x = 0; x < 16; x++) {
      const sym = row[x] ?? ".";
      if (sym === "." || sym === " ") continue;
      const color = colorMap.get(sym) || "#10B981";
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }

  return canvas;
}

export function spriteToDataUrl(sprite: PixelSprite, scale = 12): string {
  return renderSpriteToCanvas(sprite, scale).toDataURL("image/png");
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Falha ao gerar PNG da textura."));
        return;
      }
      blob
        .arrayBuffer()
        .then((buf) => resolve(new Uint8Array(buf)))
        .catch(reject);
    }, "image/png");
  });
}

export function generatePartFaceCanvas(
  part: CreaturePartSpec,
  face: "front" | "side" | "top"
): HTMLCanvasElement {
  const size = 16;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const seed = part.name
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = deterministicNoise(x, y, seed + (face === "front" ? 1 : 7));
      let delta = Math.round((n - 0.5) * 26);

      if (part.pattern === "scales" && (x + y) % 3 === 0) {
        delta -= 18;
      } else if (part.pattern === "crystal") {
        delta = (x + y) % 4 === 0 ? 32 : -14;
      } else if (part.pattern === "stone" || part.pattern === "armor") {
        if (x === 0 || y === 0 || x === size - 1 || y === size - 1) {
          delta -= 24;
        }
      } else if (part.pattern === "wood" && x % 3 === 0) {
        delta -= 16;
      }

      const useAccent =
        (part.pattern === "fur" && n > 0.78) ||
        (part.pattern === "scales" && n > 0.74) ||
        (part.pattern === "crystal" && n > 0.7) ||
        (part.pattern === "robe" && (y === 0 || y === 1 || y === 13 || y === 14));

      ctx.fillStyle = shadeColor(useAccent ? part.accentColor : part.baseColor, delta);
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Detail overlays on front face
  if (face === "front") {
    if (part.pattern === "villager_face") {
      // Unibrow
      ctx.fillStyle = shadeColor(part.accentColor || "#3D2B1F", -30);
      ctx.fillRect(3, 5, 10, 2);
      // Sclera + glowing/emerald eyes
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(3, 7, 3, 2);
      ctx.fillRect(10, 7, 3, 2);
      ctx.fillStyle = part.eyeColor || "#10B981";
      ctx.fillRect(4, 7, 2, 2);
      ctx.fillRect(10, 7, 2, 2);
      // Subtle mouth line
      ctx.fillStyle = shadeColor(part.baseColor, -42);
      ctx.fillRect(6, 13, 4, 1);
    } else if (part.pattern === "creature_face") {
      // Fierce/expressive mob eyes
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(2, 6, 4, 3);
      ctx.fillRect(10, 6, 4, 3);
      ctx.fillStyle = part.eyeColor || "#38BDF8";
      ctx.fillRect(3, 7, 2, 2);
      ctx.fillRect(11, 7, 2, 2);
      // Snout / mouth accent
      ctx.fillStyle = shadeColor(part.accentColor, -24);
      ctx.fillRect(5, 11, 6, 3);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(6, 12, 4, 1);
    } else if (part.pattern === "robe" && part.role === "body") {
      // Belt & tunic clasp
      ctx.fillStyle = shadeColor(part.accentColor, -12);
      ctx.fillRect(0, 9, 16, 2);
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(6, 9, 4, 2);
      // Vertical robe seam
      ctx.fillStyle = shadeColor(part.accentColor, 12);
      ctx.fillRect(7, 2, 2, 7);
    } else if (part.pattern === "armor" && part.role === "body") {
      // Chestplate emblem
      ctx.fillStyle = part.accentColor;
      ctx.fillRect(5, 4, 6, 5);
      ctx.fillStyle = part.eyeColor || "#38BDF8";
      ctx.fillRect(7, 5, 2, 3);
    }
  }

  return canvas;
}

export function generateCreatureSkinAtlasCanvas(creature: ModCreature): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, 64, 64);

  // Tile up to 16 part swatches (each 16x16 in a 4x4 grid of the 64x64 atlas)
  const parts = creature.parts.slice(0, 16);
  parts.forEach((part, idx) => {
    const gx = (idx % 4) * 16;
    const gy = Math.floor(idx / 4) * 16;
    const faceCanvas = generatePartFaceCanvas(part, idx === 0 || part.role === "head" ? "front" : "side");
    ctx.drawImage(faceCanvas, gx, gy, 16, 16);
  });

  // Ensure head front is clearly painted if not already in slot 0
  const head = parts.find((p) => p.role === "head");
  if (head) {
    const headCanvas = generatePartFaceCanvas(head, "front");
    ctx.drawImage(headCanvas, 0, 0, 16, 16);
  }

  return canvas;
}

export function generatePackIconCanvas(modName: string, primaryHex = "#10B981"): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, 128, 128);

  // Pixel border
  ctx.fillStyle = primaryHex;
  ctx.fillRect(8, 8, 112, 8);
  ctx.fillRect(8, 112, 112, 8);
  ctx.fillRect(8, 8, 8, 112);
  ctx.fillRect(112, 8, 8, 112);

  // Voxel block emblem
  ctx.fillStyle = shadeColor(primaryHex, 25);
  ctx.fillRect(36, 36, 56, 56);
  ctx.fillStyle = shadeColor(primaryHex, -20);
  ctx.fillRect(44, 44, 40, 40);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 28px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const initials = (modName || "MC")
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("")
    .slice(0, 2);
  ctx.fillText(initials || "MC", 64, 65);

  return canvas;
}

export function generateBedrockGeometryJson(creature: ModCreature): string {
  const bones = creature.parts.map((part, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const [w, h, d] = part.size;
    const [px, py, pz] = part.position;

    return {
      name: part.name.replace(/[^a-zA-Z0-9_]/g, "_") || `part_${idx}`,
      pivot: [px, py, pz],
      ...(part.rotation ? { rotation: part.rotation } : {}),
      cubes: [
        {
          origin: [px - w / 2, py - h / 2, pz - d / 2],
          size: [w, h, d],
          uv: [col * 16, row * 16],
        },
      ],
    };
  });

  const geo = {
    format_version: "1.12.0",
    "minecraft:geometry": [
      {
        description: {
          identifier: `geometry.${creature.id}`,
          texture_width: 64,
          texture_height: 64,
          visible_bounds_width: 3,
          visible_bounds_height: 3.5,
          visible_bounds_offset: [0, 1.5, 0],
        },
        bones,
      },
    ],
  };

  return JSON.stringify(geo, null, 2);
}
