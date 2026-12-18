import { useEffect, useRef } from "react";
import type { ModCreature, PixelSprite } from "../types/mod";
import {
  generateCreatureSkinAtlasCanvas,
  renderSpriteToCanvas,
} from "../utils/pixelArt";

interface PixelSpriteThumbProps {
  sprite: PixelSprite;
  size?: number;
  alt: string;
}

export function PixelSpriteThumb({
  sprite,
  size = 48,
  alt,
}: PixelSpriteThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const dest = canvasRef.current;
    if (!dest) return;
    const src = renderSpriteToCanvas(sprite, 1);
    const ctx = dest.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, dest.width, dest.height);
    ctx.drawImage(src, 0, 0, dest.width, dest.height);
  }, [sprite]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={alt}
      className="pixelated rounded border border-[#263244] bg-[#0B1017] shrink-0"
      style={{ width: size, height: size }}
    />
  );
}

interface CreatureSkinThumbProps {
  creature: ModCreature;
  size?: number;
}

export function CreatureSkinThumb({
  creature,
  size = 96,
}: CreatureSkinThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const dest = canvasRef.current;
    if (!dest) return;
    const src = generateCreatureSkinAtlasCanvas(creature);
    const ctx = dest.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, dest.width, dest.height);
    ctx.drawImage(src, 0, 0, dest.width, dest.height);
  }, [creature]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={`Textura PNG 64x64 de ${creature.displayName}`}
      className="pixelated rounded border border-[#263244] bg-[#0B1017] shrink-0"
      style={{ width: size, height: size }}
    />
  );
}
