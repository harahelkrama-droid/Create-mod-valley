export type MinecraftEdition = 'java' | 'bedrock';

export type JavaLoader = 'fabric' | 'forge' | 'neoforge';

export interface ModConfig {
  edition: MinecraftEdition;
  version: string;
  loader: JavaLoader;
  modName: string;
  modId: string;
  idea: string;
}

export type CreaturePartRole =
  | 'head'
  | 'hat'
  | 'nose'
  | 'body'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'wingLeft'
  | 'wingRight'
  | 'tail'
  | 'accessory';

export type CreaturePattern =
  | 'villager_face'
  | 'creature_face'
  | 'robe'
  | 'fur'
  | 'scales'
  | 'armor'
  | 'crystal'
  | 'wings'
  | 'wood'
  | 'stone'
  | 'solid';

export interface CreaturePartSpec {
  name: string;
  role: CreaturePartRole;
  size: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  baseColor: string;
  accentColor: string;
  eyeColor?: string;
  pattern: CreaturePattern;
  emissive?: boolean;
}

export interface VillagerTrade {
  inputItem: string;
  inputCount: number;
  outputItem: string;
  outputCount: number;
  maxUses: number;
}

export interface ModCreature {
  id: string;
  displayName: string;
  kind: 'villager' | 'passive_mob' | 'hostile_mob' | 'pet' | 'boss';
  description: string;
  health: number;
  speed: number;
  attackDamage: number;
  scale: number;
  spawnBiomes: string[];
  behaviors: string[];
  drops: string[];
  trades: VillagerTrade[];
  parts: CreaturePartSpec[];
}

export interface PaletteColor {
  symbol: string;
  hex: string;
}

export interface PixelSprite {
  palette: PaletteColor[];
  rows: string[];
}

export interface ModItem {
  id: string;
  displayName: string;
  category: 'weapon' | 'tool' | 'armor' | 'food' | 'spawn_egg' | 'material';
  description: string;
  damage: number;
  durability: number;
  craftRecipe: string[];
  sprite: PixelSprite;
}

export interface ModBlock {
  id: string;
  displayName: string;
  description: string;
  hardness: number;
  lightLevel: number;
  dropsItem: string;
  sprite: PixelSprite;
}

export interface ModVisualDesign {
  modName: string;
  modId: string;
  summary: string;
  visualTheme: string;
  creatures: ModCreature[];
  items: ModItem[];
  blocks: ModBlock[];
}

export interface GeneratedModFile {
  path: string;
  content: string;
  language: string;
  description: string;
}

export interface GeneratedModBundle {
  modName: string;
  modId: string;
  edition: MinecraftEdition;
  version: string;
  loader?: JavaLoader;
  packageFormat: string;
  installSteps: string[];
  files: GeneratedModFile[];
}
