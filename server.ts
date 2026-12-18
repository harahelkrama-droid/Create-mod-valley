import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import type { ModConfig, ModVisualDesign } from "./src/types/mod.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function sanitizeModId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 24) || "meu_mod_mc";
}

const visualDesignSchema = {
  type: "object",
  properties: {
    modName: { type: "string" },
    modId: { type: "string" },
    summary: { type: "string" },
    visualTheme: { type: "string" },
    creatures: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          displayName: { type: "string" },
          kind: {
            type: "string",
            enum: ["villager", "passive_mob", "hostile_mob", "pet", "boss"],
          },
          description: { type: "string" },
          health: { type: "number" },
          speed: { type: "number" },
          attackDamage: { type: "number" },
          scale: { type: "number" },
          spawnBiomes: { type: "array", items: { type: "string" } },
          behaviors: { type: "array", items: { type: "string" } },
          drops: { type: "array", items: { type: "string" } },
          trades: {
            type: "array",
            items: {
              type: "object",
              properties: {
                inputItem: { type: "string" },
                inputCount: { type: "integer" },
                outputItem: { type: "string" },
                outputCount: { type: "integer" },
                maxUses: { type: "integer" },
              },
              required: ["inputItem", "inputCount", "outputItem", "outputCount", "maxUses"],
            },
          },
          parts: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                role: {
                  type: "string",
                  enum: [
                    "head",
                    "hat",
                    "nose",
                    "body",
                    "leftArm",
                    "rightArm",
                    "leftLeg",
                    "rightLeg",
                    "wingLeft",
                    "wingRight",
                    "tail",
                    "accessory",
                  ],
                },
                size: { type: "array", items: { type: "number" } },
                position: { type: "array", items: { type: "number" } },
                rotation: { type: "array", items: { type: "number" } },
                baseColor: { type: "string" },
                accentColor: { type: "string" },
                eyeColor: { type: "string" },
                pattern: {
                  type: "string",
                  enum: [
                    "villager_face",
                    "creature_face",
                    "robe",
                    "fur",
                    "scales",
                    "armor",
                    "crystal",
                    "wings",
                    "wood",
                    "stone",
                    "solid",
                  ],
                },
                emissive: { type: "boolean" },
              },
              required: [
                "name",
                "role",
                "size",
                "position",
                "baseColor",
                "accentColor",
                "pattern",
              ],
            },
          },
        },
        required: [
          "id",
          "displayName",
          "kind",
          "description",
          "health",
          "speed",
          "attackDamage",
          "scale",
          "spawnBiomes",
          "behaviors",
          "drops",
          "trades",
          "parts",
        ],
      },
    },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          displayName: { type: "string" },
          category: {
            type: "string",
            enum: ["weapon", "tool", "armor", "food", "spawn_egg", "material"],
          },
          description: { type: "string" },
          damage: { type: "number" },
          durability: { type: "integer" },
          craftRecipe: { type: "array", items: { type: "string" } },
          sprite: {
            type: "object",
            properties: {
              palette: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    symbol: { type: "string" },
                    hex: { type: "string" },
                  },
                  required: ["symbol", "hex"],
                },
              },
              rows: { type: "array", items: { type: "string" } },
            },
            required: ["palette", "rows"],
          },
        },
        required: [
          "id",
          "displayName",
          "category",
          "description",
          "damage",
          "durability",
          "craftRecipe",
          "sprite",
        ],
      },
    },
    blocks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          displayName: { type: "string" },
          description: { type: "string" },
          hardness: { type: "number" },
          lightLevel: { type: "integer" },
          dropsItem: { type: "string" },
          sprite: {
            type: "object",
            properties: {
              palette: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    symbol: { type: "string" },
                    hex: { type: "string" },
                  },
                  required: ["symbol", "hex"],
                },
              },
              rows: { type: "array", items: { type: "string" } },
            },
            required: ["palette", "rows"],
          },
        },
        required: ["id", "displayName", "description", "hardness", "lightLevel", "dropsItem", "sprite"],
      },
    },
  },
  required: ["modName", "modId", "summary", "visualTheme", "creatures", "items", "blocks"],
};

const generatedCodeSchema = {
  type: "object",
  properties: {
    packageFormat: { type: "string" },
    installSteps: { type: "array", items: { type: "string" } },
    files: {
      type: "array",
      items: {
        type: "object",
        properties: {
          path: { type: "string" },
          content: { type: "string" },
          language: { type: "string" },
          description: { type: "string" },
        },
        required: ["path", "content", "language", "description"],
      },
    },
  },
  required: ["packageFormat", "installSteps", "files"],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.post("/api/mod/design-visual", async (req, res) => {
    try {
      const {
        config,
        refinementPrompt,
        previousDesign,
      }: {
        config: ModConfig;
        refinementPrompt?: string;
        previousDesign?: ModVisualDesign;
      } = req.body;

      if (!config || !config.idea?.trim()) {
        res.status(400).json({ error: "Descreva a ideia do mod antes de gerar o visual." });
        return;
      }

      const ai = getGeminiClient();
      const modId = sanitizeModId(config.modId || config.modName || config.idea.slice(0, 20));
      const editionLabel =
        config.edition === "java"
          ? `Minecraft: Java Edition (${config.version}, Loader: ${config.loader.toUpperCase()})`
          : `Minecraft: Bedrock Edition (${config.version})`;

      const systemInstruction = `Você é um designer-chefe de mods de Minecraft (estilo Blockbench + Mojang pixel art).
Seu trabalho nesta ETAPA 1 é criar APENAS o projeto VISUAL, artístico e estrutural do mod para aprovação do usuário antes de gerar o código.
Todas as descrições, nomes exibidos e comportamentos devem estar em Português (pt-BR). IDs técnicos devem ser em snake_case inglês/ascii minúsculo (ex: "crystal_golem", "alchemist_villager").

REGRAS PARA CRIATURAS E VILLAGERS (creatures):
- Se a ideia mencionar villagers, NPCs, comerciantes, mobs, monstros, chefes ou pets, crie criaturas reais e detalhadas em "creatures" (pelo menos 1 criatura se a ideia envolver seres vivos, ou 1-2 criaturas que representem o mod).
- Cada criatura é montada como um modelo 3D voxel articulado no padrão Minecraft (16 unidades = 1 bloco, Y=0 é o chão!).
- Use de 6 a 12 partes ("parts") bem proporcionadas!
  - Exemplo de Villager (altura total ~32 unidades, Y=0 no chão):
    - leftLeg: size [4, 12, 4], position [-2, 6, 0], pattern "robe"
    - rightLeg: size [4, 12, 4], position [2, 6, 0], pattern "robe"
    - body (túnica): size [8, 12, 6], position [0, 18, 0], pattern "robe"
    - leftArm: size [4, 10, 4], position [-6, 19, 0], pattern "robe"
    - rightArm: size [4, 10, 4], position [6, 19, 0], pattern "robe"
    - head: size [8, 10, 8], position [0, 29, 0], pattern "villager_face"
    - nose (obrigatório para villager!): role "nose", size [2, 4, 2], position [0, 27, 5], pattern "solid"
    - hat (opcional, chapéu/capuz/coroa): role "hat", size [10, 3, 10], position [0, 34.5, 0], pattern "armor" ou "robe"
  - Exemplo de Criatura / Monstro / Dragão / Golem / Pet:
    - Ajuste proporções, adicione asas ("wingLeft", "wingRight"), cauda ("tail"), chifres/cristais ("accessory"), garras, etc.
    - Garanta que todas as partes se conectem organicamente (sem partes flutuando longe do corpo) e que as pernas/base toquem Y=0 (position.y = size[1] / 2).
- Use cores hexadecimais vibrantes e harmônicas (ex: "#3B82F6", "#D4A373") em baseColor, accentColor e eyeColor.
- Se for villager ou comerciante, preencha "trades" com 2 a 4 trocas balanceadas (ex: inputItem: "minecraft:emerald", outputItem: "${modId}:...").

REGRAS PARA SPRITES PIXEL ART 16x16 (items e blocks):
- Sempre crie pelo menos 1-3 itens e 0-2 blocos relacionados à ideia (ex: ovo de invocação, ferramenta/espada/poção, bloco temático).
- O campo "sprite" DEVE ter EXATAMENTE 16 strings em "rows", e CADA string DEVE ter EXATAMENTE 16 caracteres!
- Use "." (ponto) para pixel transparente em itens (blocos devem ser preenchidos nas 16x16 posições sem transparência externa).
- Defina todos os outros caracteres usados em "palette" (ex: [{"symbol": "A", "hex": "#10B981"}, ...]), com 4 a 8 cores formando sombreamento real (borda escura, cor base, brilho/highlight).

Responda estritamente no JSON estruturado.`;

      const userPrompt = previousDesign && refinementPrompt
        ? `Edição alvo: ${editionLabel}
Mod ID base: ${modId}
Design anterior: ${JSON.stringify(previousDesign)}

PEDIDO DE AJUSTE VISUAL DO USUÁRIO:
"${refinementPrompt}"

Aplique os ajustes pedidos mantendo a coerência do mod, proporções 3D corretas no padrão Minecraft (Y=0 é o chão) e sprites 16x16 válidos.`
        : `Edição alvo: ${editionLabel}
Nome sugerido: ${config.modName || "Auto"}
Mod ID sugerido: ${modId}

IDEIA DO MOD DO USUÁRIO:
"${config.idea}"

Crie o visual completo deste mod: criaturas/villagers em 3D voxel articulado (se aplicável à ideia, ou se o usuário pedir), itens com pixel art 16x16 e blocos temáticos.`;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: visualDesignSchema,
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error("A IA não retornou um projeto visual válido.");
      }

      const design = JSON.parse(raw) as ModVisualDesign;
      design.modId = sanitizeModId(design.modId || modId);

      // Normalize 16x16 sprites so canvas rendering never fails
      const normalizeSprite = (sprite: { palette: { symbol: string; hex: string }[]; rows: string[] }, isBlock: boolean) => {
        const rows = Array.from({ length: 16 }, (_, r) => {
          const line = sprite?.rows?.[r] ?? (isBlock ? "AAAAAAAAAAAAAAAA" : "................");
          return line.padEnd(16, isBlock ? "A" : ".").slice(0, 16);
        });
        const palette = sprite?.palette?.length
          ? sprite.palette
          : [{ symbol: "A", hex: "#10B981" }];
        return { palette, rows };
      };

      design.items = (design.items || []).map((item) => ({
        ...item,
        id: sanitizeModId(item.id),
        sprite: normalizeSprite(item.sprite, false),
      }));

      design.blocks = (design.blocks || []).map((block) => ({
        ...block,
        id: sanitizeModId(block.id),
        sprite: normalizeSprite(block.sprite, true),
      }));

      design.creatures = (design.creatures || []).map((creature) => ({
        ...creature,
        id: sanitizeModId(creature.id),
        parts: (creature.parts || []).map((part) => ({
          ...part,
          size: [
            Math.max(1, Number(part.size?.[0] || 4)),
            Math.max(1, Number(part.size?.[1] || 4)),
            Math.max(1, Number(part.size?.[2] || 4)),
          ],
          position: [
            Number(part.position?.[0] || 0),
            Number(part.position?.[1] || 4),
            Number(part.position?.[2] || 0),
          ],
        })),
      }));

      res.json({ design });
    } catch (err: unknown) {
      console.error("Error in /api/mod/design-visual:", err);
      const message =
        err instanceof Error ? err.message : "Erro ao gerar visual do mod.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/mod/generate-code", async (req, res) => {
    try {
      const {
        config,
        design,
      }: {
        config: ModConfig;
        design: ModVisualDesign;
      } = req.body;

      if (!config || !design) {
        res.status(400).json({ error: "Configuração ou design visual ausente." });
        return;
      }

      const ai = getGeminiClient();
      const modId = sanitizeModId(design.modId || config.modId);

      // Build deterministic UUIDs for Bedrock manifests
      const uuid = () =>
        "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          const v = c === "x" ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        });

      const isBedrock = config.edition === "bedrock";

      const systemInstruction = isBedrock
        ? `Você é um engenheiro especialista em Add-ons para Minecraft: Bedrock Edition (${config.version}).
O usuário já APROVOU o design visual. Agora gere TODOS os arquivos de código e configuração para um arquivo .mcaddon funcional e pronto para ser importado diretamente no Minecraft Bedrock!

ESTRUTURA OBRIGATÓRIA PARA BEDROCK (.mcaddon):
Os caminhos dos arquivos ("path") devem começar com "behavior_pack/" ou "resource_pack/":
1. behavior_pack/manifest.json (use UUIDs válidos: header ${uuid()}, module data ${uuid()}, dependência do resource_pack ${uuid()})
2. resource_pack/manifest.json (header com o UUID de dependência acima, module resources ${uuid()})
3. Para CADA criatura em design.creatures:
   - behavior_pack/entities/<creature_id>.json (format_version "1.20.80" ou compatível com ${config.version}, component_groups, minecraft:health, minecraft:movement, minecraft:behavior.*, minecraft:trade_table se for villager!)
   - Se for villager/comerciante: behavior_pack/trading/<creature_id>_trades.json com as trocas exatas do design!
   - resource_pack/entity/<creature_id>.entity.json (apontando para geometry.<creature_id>, textures/entity/<creature_id>, render_controllers/controller.render.<creature_id>)
   - resource_pack/render_controllers/<creature_id>.render_controllers.json
   (OBS: Os arquivos .geo.json e .png das criaturas e itens serão gerados automaticamente pelo sistema a partir do modelo 3D aprovado e adicionados junto no .mcaddon!)
4. Para CADA item em design.items:
   - behavior_pack/items/<item_id>.json (com minecraft:icon apontando para "<item_id>", dano/durabilidade/categoria)
   - behavior_pack/recipes/<item_id>.json (receita de craft válida se aplicável)
5. resource_pack/textures/item_texture.json (mapeando cada item_id para "textures/items/<item_id>")
6. Para CADA bloco em design.blocks:
   - behavior_pack/blocks/<block_id>.json
   - resource_pack/blocks.json
   - resource_pack/textures/terrain_texture.json (mapeando cada block_id para "textures/blocks/<block_id>")
7. behavior_pack/loot_tables/entities/<creature_id>.json (para drops das criaturas)
8. resource_pack/texts/pt_BR.lang e resource_pack/texts/en_US.lang (com nomes traduzidos de entidades, itens, blocos e spawn eggs)

Em "packageFormat", retorne "Pacote .mcaddon (Bedrock Behavior + Resource Pack)".
Em "installSteps", forneça passos claros em Português explicando como baixar o arquivo .mcaddon e clicar duas vezes para importar direto no Minecraft Bedrock (Windows, Android, iOS) e ativar nos Pacotes de Comportamento e Recursos.
Gere código completo, válido, sem placeholders como "// TODO".`
        : `Você é um engenheiro especialista em mods para Minecraft: Java Edition ${config.version} usando ${config.loader.toUpperCase()}.
O usuário já APROVOU o design visual. Agora gere um projeto de Mod Java COMPLETO, bem estruturado e pronto para compilação/uso, E TAMBÉM arquivos de Resource Pack / Data Pack inclusos!

ESTRUTURA OBRIGATÓRIA PARA JAVA EDITION (${config.loader.toUpperCase()} - ${config.version}):
Use pacote base "com.craftforge.${modId}":
1. build.gradle e gradle.properties e settings.gradle (configurados corretamente para Minecraft ${config.version} e ${config.loader.toUpperCase()})
2. Metadados do mod:
   - Se Fabric: src/main/resources/fabric.mod.json
   - Se Forge: src/main/resources/META-INF/mods.toml
   - Se NeoForge: src/main/resources/META-INF/neoforge.mods.toml
3. Classe principal do mod: src/main/java/com/craftforge/${modId}/${modId.replace(/(^|_)([a-z])/g, (_, __, c) => c.toUpperCase())}Mod.java
4. Para CADA criatura em design.creatures:
   - Entidade completa em Java: src/main/java/com/craftforge/${modId}/entity/<CreatureClass>Entity.java (com atributos de vida/velocidade/dano, goals de IA, e se for villager, profissão/trocas ou interação customizada!)
   - Modelo 3D Java em src/main/java/com/craftforge/${modId}/client/model/<CreatureClass>Model.java (usando as mesmas dimensões/partes do design 3D aprovado!)
   - Renderer Java em src/main/java/com/craftforge/${modId}/client/renderer/<CreatureClass>Renderer.java
   - Registro em ModEntities.java
5. Itens e Blocos:
   - ModItems.java (incluindo Spawn Eggs para cada criatura + armas/ferramentas/itens do design!)
   - ModBlocks.java (se houver blocos)
   - Client entrypoint (para registrar EntityRenderer e EntityModelLayer)
6. Assets e Data JSONs completos em src/main/resources/:
   - assets/${modId}/lang/pt_br.json e en_us.json
   - assets/${modId}/models/item/<item_id>.json para cada item
   - assets/${modId}/blockstates/<block_id>.json e models/block/<block_id>.json para cada bloco
   - data/${modId}/loot_table/entities/<creature_id>.json (ou loot_tables/ para <=1.20.4)
   - data/${modId}/recipe/<item_id>.json (ou recipes/ para <=1.20.4)
   (OBS: As texturas .png reais de 16x16 e 64x64 serão inseridas automaticamente pelo empacotador em src/main/resources/assets/${modId}/textures/...!)
7. Também inclua um README_INSTALACAO.txt em Português explicando exatamente como rodar "./gradlew build" para gerar o .jar final para a pasta "mods" do Minecraft ${config.version} (${config.loader.toUpperCase()})!

Em "packageFormat", retorne "Projeto Mod Java ${config.loader.toUpperCase()} (${config.version}) + Texturas PNG + Scripts".
Em "installSteps", dê instruções claras e diretas em Português para colocar no Minecraft Java.
Gere código Java e JSON completo, limpo, sem abreviações ou "// rest of code".`;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        system_instruction: systemInstruction,
        input: `Configuração: ${JSON.stringify(config)}
Design Visual Aprovado: ${JSON.stringify({
          modName: design.modName,
          modId,
          summary: design.summary,
          creatures: design.creatures.map((c) => ({
            ...c,
            parts: c.parts.map((p) => ({
              name: p.name,
              role: p.role,
              size: p.size,
              position: p.position,
              rotation: p.rotation,
            })),
          })),
          items: design.items.map((i) => ({
            id: i.id,
            displayName: i.displayName,
            category: i.category,
            description: i.description,
            damage: i.damage,
            durability: i.durability,
            craftRecipe: i.craftRecipe,
          })),
          blocks: design.blocks.map((b) => ({
            id: b.id,
            displayName: b.displayName,
            description: b.description,
            hardness: b.hardness,
            lightLevel: b.lightLevel,
            dropsItem: b.dropsItem,
          })),
        })}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: generatedCodeSchema,
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error("A IA não retornou os arquivos do mod.");
      }

      const generated = JSON.parse(raw) as {
        packageFormat: string;
        installSteps: string[];
        files: { path: string; content: string; language: string; description: string }[];
      };

      res.json({
        bundle: {
          modName: design.modName,
          modId,
          edition: config.edition,
          version: config.version,
          loader: config.edition === "java" ? config.loader : undefined,
          packageFormat: generated.packageFormat,
          installSteps: generated.installSteps,
          files: generated.files,
        },
      });
    } catch (err: unknown) {
      console.error("Error in /api/mod/generate-code:", err);
      const message =
        err instanceof Error ? err.message : "Erro ao gerar código completo do mod.";
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CraftForge Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
