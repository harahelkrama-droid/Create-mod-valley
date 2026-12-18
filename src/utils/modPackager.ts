import JSZip from "jszip";
import type { GeneratedModBundle, ModVisualDesign } from "../types/mod";
import {
  canvasToPngBytes,
  generateBedrockGeometryJson,
  generateCreatureSkinAtlasCanvas,
  generatePackIconCanvas,
  renderSpriteToCanvas,
} from "./pixelArt";

export async function buildDownloadableArchive(
  bundle: GeneratedModBundle,
  design: ModVisualDesign
): Promise<{ blob: Blob; filename: string }> {
  const zip = new JSZip();
  const isBedrock = bundle.edition === "bedrock";

  // Add all generated code / config files
  for (const file of bundle.files) {
    const cleanPath = file.path.replace(/^\/+/, "");
    zip.file(cleanPath, file.content);
  }

  const primaryAccent =
    design.creatures[0]?.parts[0]?.baseColor ||
    design.items[0]?.sprite?.palette[0]?.hex ||
    "#10B981";
  const iconBytes = await canvasToPngBytes(
    generatePackIconCanvas(design.modName, primaryAccent)
  );

  if (isBedrock) {
    // Pack icons for Behavior & Resource packs
    zip.file("behavior_pack/pack_icon.png", iconBytes);
    zip.file("resource_pack/pack_icon.png", iconBytes);

    // Real 3D .geo.json and 64x64 .png textures for every creature
    for (const creature of design.creatures) {
      zip.file(
        `resource_pack/models/entity/${creature.id}.geo.json`,
        generateBedrockGeometryJson(creature)
      );
      const skinBytes = await canvasToPngBytes(
        generateCreatureSkinAtlasCanvas(creature)
      );
      zip.file(`resource_pack/textures/entity/${creature.id}.png`, skinBytes);
    }

    // Real 16x16 .png textures for every item
    for (const item of design.items) {
      const itemBytes = await canvasToPngBytes(renderSpriteToCanvas(item.sprite, 1));
      zip.file(`resource_pack/textures/items/${item.id}.png`, itemBytes);
    }

    // Real 16x16 .png textures for every block
    for (const block of design.blocks) {
      const blockBytes = await canvasToPngBytes(renderSpriteToCanvas(block.sprite, 1));
      zip.file(`resource_pack/textures/blocks/${block.id}.png`, blockBytes);
    }

    const blob = await zip.generateAsync({ type: "blob" });
    return {
      blob,
      filename: `${bundle.modId}.mcaddon`,
    };
  } else {
    // Java Edition: add real PNG textures inside src/main/resources/assets/<modId>/textures/
    const texBase = `src/main/resources/assets/${bundle.modId}/textures`;
    zip.file(`src/main/resources/assets/${bundle.modId}/icon.png`, iconBytes);

    for (const creature of design.creatures) {
      const skinBytes = await canvasToPngBytes(
        generateCreatureSkinAtlasCanvas(creature)
      );
      zip.file(`${texBase}/entity/${creature.id}.png`, skinBytes);
    }

    for (const item of design.items) {
      const itemBytes = await canvasToPngBytes(renderSpriteToCanvas(item.sprite, 1));
      zip.file(`${texBase}/item/${item.id}.png`, itemBytes);
    }

    for (const block of design.blocks) {
      const blockBytes = await canvasToPngBytes(renderSpriteToCanvas(block.sprite, 1));
      zip.file(`${texBase}/block/${block.id}.png`, blockBytes);
    }

    // Also include a ready-to-drop Resource Pack zip folder inside for immediate testing of textures & lang
    const rpBase = `resource_pack_pronto`;
    zip.file(
      `${rpBase}/pack.mcmeta`,
      JSON.stringify(
        {
          pack: {
            pack_format: 34,
            description: `${design.modName} — Texturas oficiais geradas pelo CraftForge Studio`,
          },
        },
        null,
        2
      )
    );
    zip.file(`${rpBase}/pack.png`, iconBytes);
    for (const item of design.items) {
      const itemBytes = await canvasToPngBytes(renderSpriteToCanvas(item.sprite, 1));
      zip.file(`${rpBase}/assets/${bundle.modId}/textures/item/${item.id}.png`, itemBytes);
    }
    for (const block of design.blocks) {
      const blockBytes = await canvasToPngBytes(renderSpriteToCanvas(block.sprite, 1));
      zip.file(`${rpBase}/assets/${bundle.modId}/textures/block/${block.id}.png`, blockBytes);
    }

    // Add build helper scripts
    zip.file(
      "compilar-mod-windows.bat",
      `@echo off\necho Compilando ${design.modName}...\ncall gradlew.bat build\necho.\necho Pronto! Pegue o arquivo .jar dentro de build\\libs\\ e coloque na pasta mods do seu Minecraft!\npause\n`
    );
    zip.file(
      "compilar-mod-linux-mac.sh",
      `#!/usr/bin/env bash\nset -e\necho "Compilando ${design.modName}..."\nchmod +x gradlew 2>/dev/null || true\n./gradlew build\necho "Pronto! Pegue o arquivo .jar dentro de build/libs/ e coloque na pasta mods do seu Minecraft!"\n`
    );

    const blob = await zip.generateAsync({ type: "blob" });
    return {
      blob,
      filename: `${bundle.modId}-java-${bundle.loader || "fabric"}-${bundle.version}.zip`,
    };
  }
}
