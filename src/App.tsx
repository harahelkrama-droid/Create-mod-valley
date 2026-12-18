import { useMemo, useState } from "react";
import {
  ArrowRight,
  Box,
  CheckCircle2,
  Code2,
  Cpu,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Swords,
  UserCheck,
  Wand2,
} from "lucide-react";
import type {
  GeneratedModBundle,
  JavaLoader,
  MinecraftEdition,
  ModConfig,
  ModVisualDesign,
} from "./types/mod";
import { MobPreview3D, type PreviewTarget } from "./components/MobPreview3D";
import {
  CreatureSkinThumb,
  PixelSpriteThumb,
} from "./components/PixelPreviewThumb";
import { CodeExplorer } from "./components/CodeExplorer";

type WorkflowStage = "setup" | "visual" | "code";

const JAVA_VERSIONS = [
  "1.21.4",
  "1.21.1",
  "1.20.4",
  "1.20.1",
  "1.19.4",
  "1.18.2",
  "1.16.5",
];

const BEDROCK_VERSIONS = [
  "1.21.50",
  "1.21.40",
  "1.21.0",
  "1.20.80",
  "1.20.60",
  "1.19.80",
];

const IDEA_PRESETS = [
  {
    title: "Villager Alquimista & Golem de Ametista",
    idea: "Crie um Villager Alquimista Místico com chapéu roxo pontudo que vende poções raras e amuletos em troca de esmeraldas, acompanhado por um Golem de Ametista guardião e uma Poção de Cristal + Bloco de Altar Arcano.",
  },
  {
    title: "Dragão Guardião de Esmeralda",
    idea: "Um Dragão de Esmeralda domesticável que voa com asas grandes, tem olhos brilhantes verdes, ataca mobs hostis, dropa Escama de Esmeralda e permite fabricar a Espada do Dragão.",
  },
  {
    title: "Villager Ferreiro Anão & Forja Rúnica",
    idea: "Um Villager Ferreiro Anão com barba detalhada e elmo dourado que troca minérios por ferramentas rúnicas, mais um Martelo Rúnico e um Bloco de Forja Luminosa.",
  },
  {
    title: "Rei Slime Sombrio (Boss)",
    idea: "Um chefe Rei Slime Sombrio gigante com coroa dourada e olhos roxos brilhantes que aparece em pântanos, além de um Cajado Gravitacional e Geleia Real.",
  },
];

function sanitizeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 24) || "meu_mod_mc"
  );
}

export default function App() {
  const [stage, setStage] = useState<WorkflowStage>("setup");

  const [edition, setEdition] = useState<MinecraftEdition>("bedrock");
  const [version, setVersion] = useState<string>(BEDROCK_VERSIONS[0]);
  const [loader, setLoader] = useState<JavaLoader>("fabric");
  const [modName, setModName] = useState<string>("");
  const [idea, setIdea] = useState<string>("");

  const [visualDesign, setVisualDesign] = useState<ModVisualDesign | null>(null);
  const [selectedPreviewKey, setSelectedPreviewKey] = useState<string>("");
  const [refinementPrompt, setRefinementPrompt] = useState<string>("");

  const [generatedBundle, setGeneratedBundle] =
    useState<GeneratedModBundle | null>(null);

  const [loadingVisual, setLoadingVisual] = useState(false);
  const [loadingCode, setLoadingCode] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const availableVersions =
    edition === "java" ? JAVA_VERSIONS : BEDROCK_VERSIONS;

  const handleSelectEdition = (next: MinecraftEdition) => {
    setEdition(next);
    setVersion(next === "java" ? JAVA_VERSIONS[0] : BEDROCK_VERSIONS[0]);
  };

  const buildConfig = (): ModConfig => {
    const effectiveName = modName.trim() || "Novo Mod CraftForge";
    return {
      edition,
      version,
      loader,
      modName: effectiveName,
      modId: sanitizeSlug(modName.trim() || idea.slice(0, 24)),
      idea: idea.trim(),
    };
  };

  const selectFirstPreviewTarget = (design: ModVisualDesign) => {
    if (design.creatures.length > 0) {
      setSelectedPreviewKey(`creature:${design.creatures[0].id}`);
    } else if (design.items.length > 0) {
      setSelectedPreviewKey(`item:${design.items[0].id}`);
    } else if (design.blocks.length > 0) {
      setSelectedPreviewKey(`block:${design.blocks[0].id}`);
    } else {
      setSelectedPreviewKey("");
    }
  };

  const handleGenerateVisual = async (isRefinement = false) => {
    if (!idea.trim()) {
      setErrorMessage("Escreva a ideia do seu mod primeiro.");
      return;
    }

    setErrorMessage(null);
    setLoadingVisual(true);
    try {
      const res = await fetch("/api/mod/design-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: buildConfig(),
          refinementPrompt: isRefinement ? refinementPrompt.trim() : undefined,
          previousDesign: isRefinement ? visualDesign : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao gerar o visual do mod.");
      }

      const design = data.design as ModVisualDesign;
      setVisualDesign(design);
      setGeneratedBundle(null);
      selectFirstPreviewTarget(design);
      if (isRefinement) {
        setRefinementPrompt("");
      }
      setStage("visual");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao conectar com o servidor."
      );
    } finally {
      setLoadingVisual(false);
    }
  };

  const handleApproveAndGenerateCode = async () => {
    if (!visualDesign) return;
    setErrorMessage(null);
    setLoadingCode(true);
    try {
      const res = await fetch("/api/mod/generate-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: buildConfig(),
          design: visualDesign,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao gerar o código completo do mod.");
      }
      setGeneratedBundle(data.bundle as GeneratedModBundle);
      setStage("code");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao gerar o código."
      );
    } finally {
      setLoadingCode(false);
    }
  };

  const handleResetProject = () => {
    setStage("setup");
    setVisualDesign(null);
    setGeneratedBundle(null);
    setRefinementPrompt("");
    setErrorMessage(null);
  };

  const previewTarget = useMemo<PreviewTarget | null>(() => {
    if (!visualDesign || !selectedPreviewKey) return null;
    const [kind, id] = selectedPreviewKey.split(":");
    if (kind === "creature") {
      const found = visualDesign.creatures.find((c) => c.id === id);
      return found ? { type: "creature", data: found } : null;
    }
    if (kind === "item") {
      const found = visualDesign.items.find((i) => i.id === id);
      return found ? { type: "item", data: found } : null;
    }
    if (kind === "block") {
      const found = visualDesign.blocks.find((b) => b.id === id);
      return found ? { type: "block", data: found } : null;
    }
    return null;
  }, [visualDesign, selectedPreviewKey]);

  return (
    <div className="min-h-screen bg-[#0D1117] text-[#E6EDF3] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="border-b border-[#263244] bg-[#0D1117]/95 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setStage("setup");
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            CraftForge Studio
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setStage("setup")}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stage === "setup"
                  ? "text-emerald-400"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              01. Jogo e Versão
            </button>
            <button
              type="button"
              disabled={!visualDesign}
              onClick={() => visualDesign && setStage("visual")}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                !visualDesign
                  ? "text-slate-600 cursor-not-allowed"
                  : stage === "visual"
                  ? "text-emerald-400 cursor-pointer"
                  : "text-slate-400 hover:text-white cursor-pointer"
              }`}
            >
              02. Visual e Criaturas
            </button>
            <button
              type="button"
              disabled={!generatedBundle}
              onClick={() => generatedBundle && setStage("code")}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                !generatedBundle
                  ? "text-slate-600 cursor-not-allowed"
                  : stage === "code"
                  ? "text-emerald-400 cursor-pointer"
                  : "text-slate-400 hover:text-white cursor-pointer"
              }`}
            >
              03. Código e Download
            </button>
            <a
              href="#how-it-works"
              onClick={(e) => {
                if (stage !== "setup") {
                  e.preventDefault();
                  setStage("setup");
                }
              }}
              className="text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Como Funciona
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetProject}
              className="px-4 py-2 rounded-lg bg-[#1A222E] hover:bg-[#232D3D] border border-[#263244] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Novo Projeto
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-8">
        {errorMessage && (
          <div className="mb-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200 flex items-center justify-between gap-4">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-medium text-red-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* STAGE 1: GAME EDITION + VERSION + IDEA */}
        {stage === "setup" && (
          <div className="space-y-10">
            <div className="max-w-3xl space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Estúdio de Criação Real</span>
                <span aria-hidden="true">·</span>
                <span>Visual 3D antes do Código</span>
                <span aria-hidden="true">·</span>
                <span>Pronto para Instalar</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                Crie seu mod de Minecraft com visualização 3D e download pronto para jogar
              </h1>
              <p className="text-base text-slate-400 leading-relaxed">
                Escolha entre Minecraft Java Edition ou Bedrock Edition, defina a versão
                exata e descreva sua ideia. Primeiro geramos o visual 3D das criaturas,
                villagers e itens para você aprovar — depois geramos todo o código e o
                pacote pronto para colocar no jogo.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Edition, Version & Loader */}
              <div className="lg:col-span-5 space-y-6 rounded-xl border border-[#263244] bg-[#131922] p-6">
                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-white">
                    1. Escolha a Edição do Minecraft
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleSelectEdition("bedrock")}
                      className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                        edition === "bedrock"
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-[#263244] bg-[#0D1117] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-semibold text-white">
                          Bedrock Edition
                        </span>
                        {edition === "bedrock" && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Gera arquivo <span className="font-mono text-slate-200">.mcaddon</span>{" "}
                        pronto: basta abrir para importar direto no PC, Celular ou Console.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectEdition("java")}
                      className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                        edition === "java"
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-[#263244] bg-[#0D1117] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-semibold text-white">
                          Java Edition
                        </span>
                        {edition === "java" && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Gera projeto Java completo (Fabric, Forge ou NeoForge) + texturas
                        PNG e Resource Pack.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <label
                    htmlFor="mc-version"
                    className="block text-sm font-semibold text-white"
                  >
                    2. Versão do Jogo
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {availableVersions.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setVersion(v)}
                        className={`px-3 py-2 rounded-lg border text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          version === v
                            ? "border-emerald-500 bg-emerald-500 text-slate-950 font-semibold"
                            : "border-[#263244] bg-[#0D1117] text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                {edition === "java" && (
                  <div className="space-y-3">
                    <label className="block text-sm font-semibold text-white">
                      Mod Loader (Java Edition)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["fabric", "forge", "neoforge"] as JavaLoader[]).map(
                        (item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setLoader(item)}
                            className={`px-3 py-2 rounded-lg border text-xs font-semibold uppercase tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              loader === item
                                ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                                : "border-[#263244] bg-[#0D1117] text-slate-300 hover:border-slate-500"
                            }`}
                          >
                            {item}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label
                    htmlFor="mod-name"
                    className="block text-sm font-semibold text-white"
                  >
                    Nome do Mod (opcional)
                  </label>
                  <input
                    id="mod-name"
                    type="text"
                    value={modName}
                    onChange={(e) => setModName(e.target.value)}
                    placeholder="Ex: Guardiões de Ametista"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#263244] bg-[#0D1117] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Right Column: Mod Idea + Quick Presets + CTA */}
              <div className="lg:col-span-7 space-y-6 rounded-xl border border-[#263244] bg-[#131922] p-6">
                <div className="space-y-2">
                  <label
                    htmlFor="mod-idea"
                    className="block text-sm font-semibold text-white"
                  >
                    3. Descreva a Ideia do Seu Mod (Criaturas, Villagers, Itens e Blocos)
                  </label>
                  <p className="text-xs text-slate-400">
                    Se você pedir villagers ou criaturas novas, vamos modelar o corpo 3D,
                    rosto, acessórios, animações e trocas antes de gerar o código.
                  </p>
                  <textarea
                    id="mod-idea"
                    rows={6}
                    value={idea}
                    onChange={(e) => setIdea(e.target.value)}
                    placeholder="Ex: Quero um Villager Mago da Floresta com chapéu verde pontudo e nariz clássico que vende cajados mágicos, acompanhado por um Espírito Lobo azul brilhante domesticável..."
                    className="w-full px-4 py-3 rounded-lg border border-[#263244] bg-[#0D1117] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 leading-relaxed resize-y"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-slate-400">
                    Ideias prontas para testar agora:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {IDEA_PRESETS.map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        onClick={() => {
                          setIdea(preset.idea);
                          if (!modName.trim()) {
                            setModName(preset.title);
                          }
                        }}
                        className="text-left p-3 rounded-lg border border-[#263244] bg-[#0D1117] hover:border-emerald-500/60 hover:bg-[#161E29] transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-200">
                          {preset.title}
                        </div>
                        <div className="text-xs text-slate-500 line-clamp-2 mt-1">
                          {preset.idea}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-[#222C3C]">
                  <div className="text-xs text-slate-400 font-mono">
                    Alvo: {edition === "bedrock" ? "Bedrock" : `Java (${loader})`} · v
                    {version}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleGenerateVisual(false)}
                    disabled={loadingVisual || !idea.trim()}
                    className="flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {loadingVisual ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Criando Criaturas e Visual 3D...
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        Gerar Visual Primeiro
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Process Strip */}
            <section
              id="how-it-works"
              className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-[#222C3C]"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  01. Edição e Versão Exata
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Adapta os manifestos, APIs, modelos geométricos e receitas para Java
                  (Fabric, Forge, NeoForge) ou Bedrock Edition.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Box className="w-4 h-4 text-emerald-400" />
                  02. Prévia 3D e Aprovação
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Inspecione villagers e mobs em 3D com animações de andar e ataque, além
                  de texturas pixel art reais antes de gerar código.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Code2 className="w-4 h-4 text-emerald-400" />
                  03. Código Completo e Download
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Baixe o arquivo .mcaddon pronto para Bedrock ou o projeto Java completo
                  com texturas PNG e scripts de compilação.
                </p>
              </div>
            </section>
          </div>
        )}

        {/* STAGE 2: 3D VISUAL PREVIEW & APPROVAL GATE */}
        {stage === "visual" && visualDesign && (
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#263244]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>Etapa de Aprovação Visual</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {edition === "bedrock"
                      ? `Bedrock ${version}`
                      : `Java ${version} (${loader})`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{visualDesign.modId}</span>
                </div>
                <h1 className="text-2xl font-bold text-white">
                  {visualDesign.modName}
                </h1>
                <p className="text-sm text-slate-400 max-w-3xl">
                  {visualDesign.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setStage("setup")}
                  className="px-4 py-2.5 rounded-lg border border-[#263244] text-sm font-medium text-slate-300 hover:bg-[#1A222E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Editar Ideia
                </button>
                <button
                  type="button"
                  onClick={handleApproveAndGenerateCode}
                  disabled={loadingCode}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loadingCode ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Gerando Código Completo...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Aprovar Visual e Gerar Código
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Selector Tabs for Creatures / Items / Blocks */}
            <div className="flex flex-wrap items-center gap-2">
              {visualDesign.creatures.map((creature) => {
                const key = `creature:${creature.id}`;
                const active = selectedPreviewKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedPreviewKey(key)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-[#263244] bg-[#131922] text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {creature.displayName}
                  </button>
                );
              })}

              {visualDesign.items.map((item) => {
                const key = `item:${item.id}`;
                const active = selectedPreviewKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedPreviewKey(key)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-[#263244] bg-[#131922] text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    {item.displayName}
                  </button>
                );
              })}

              {visualDesign.blocks.map((block) => {
                const key = `block:${block.id}`;
                const active = selectedPreviewKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedPreviewKey(key)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-[#263244] bg-[#131922] text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {block.displayName}
                  </button>
                );
              })}
            </div>

            {/* 3D Viewport + Inspector Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <MobPreview3D target={previewTarget} />

                {/* Visual Refinement Box */}
                <div className="rounded-xl border border-[#263244] bg-[#131922] p-4 space-y-3">
                  <div className="text-sm font-semibold text-white">
                    Quer ajustar algo no visual antes de aprovar?
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={refinementPrompt}
                      onChange={(e) => setRefinementPrompt(e.target.value)}
                      placeholder="Ex: Deixe o chapéu maior, mude os olhos para dourado e adicione asas..."
                      className="flex-1 px-3.5 py-2 rounded-lg border border-[#263244] bg-[#0D1117] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleGenerateVisual(true)}
                      disabled={loadingVisual || !refinementPrompt.trim()}
                      className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#263244] bg-[#1A222E] hover:bg-[#243041] disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {loadingVisual ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      Ajustar Visual
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Selected Entity/Item/Block Details & PNG Textures */}
              <div className="lg:col-span-5 space-y-4">
                {previewTarget?.type === "creature" && (
                  <div className="rounded-xl border border-[#263244] bg-[#131922] p-5 space-y-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-400 font-mono">
                          {previewTarget.data.kind} · {previewTarget.data.id}
                        </div>
                        <h3 className="text-xl font-semibold text-white mt-0.5">
                          {previewTarget.data.displayName}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {previewTarget.data.description}
                        </p>
                      </div>
                      <CreatureSkinThumb creature={previewTarget.data} size={76} />
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#222C3C]">
                      <div>
                        <div className="text-xs text-slate-400">Vida</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.health} HP
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Dano</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.attackDamage}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Partes 3D</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.parts.length} cubos
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[#222C3C]">
                      <div className="text-xs font-semibold text-slate-300">
                        Comportamentos e IA
                      </div>
                      <ul className="space-y-1 text-xs text-slate-400">
                        {previewTarget.data.behaviors.map((b, idx) => (
                          <li key={idx}>· {b}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-[#222C3C]">
                      <div className="text-xs font-semibold text-slate-300">
                        Biomas e Drops
                      </div>
                      <div className="text-xs text-slate-400">
                        Biomas:{" "}
                        <span className="text-slate-200">
                          {previewTarget.data.spawnBiomes.join(", ") || "Planícies"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Drops:{" "}
                        <span className="text-slate-200 font-mono">
                          {previewTarget.data.drops.join(", ") || "XP"}
                        </span>
                      </div>
                    </div>

                    {previewTarget.data.trades.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-[#222C3C]">
                        <div className="text-xs font-semibold text-emerald-400">
                          Trocas do Villager
                        </div>
                        <div className="space-y-1.5">
                          {previewTarget.data.trades.map((tr, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between text-xs font-mono bg-[#0D1117] border border-[#222C3C] rounded px-3 py-1.5"
                            >
                              <span className="text-slate-300">
                                {tr.inputCount}x {tr.inputItem}
                              </span>
                              <span className="text-emerald-400">→</span>
                              <span className="text-white">
                                {tr.outputCount}x {tr.outputItem}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {previewTarget?.type === "item" && (
                  <div className="rounded-xl border border-[#263244] bg-[#131922] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-400 font-mono">
                          {previewTarget.data.category} · {previewTarget.data.id}
                        </div>
                        <h3 className="text-xl font-semibold text-white mt-0.5">
                          {previewTarget.data.displayName}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {previewTarget.data.description}
                        </p>
                      </div>
                      <PixelSpriteThumb
                        sprite={previewTarget.data.sprite}
                        size={72}
                        alt={previewTarget.data.displayName}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#222C3C]">
                      <div>
                        <div className="text-xs text-slate-400">Dano</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.damage}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Durabilidade</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.durability}
                        </div>
                      </div>
                    </div>
                    {previewTarget.data.craftRecipe.length > 0 && (
                      <div className="pt-3 border-t border-[#222C3C] space-y-1">
                        <div className="text-xs font-semibold text-slate-300">
                          Receita de Fabricação
                        </div>
                        <div className="text-xs text-slate-400">
                          {previewTarget.data.craftRecipe.join(" + ")}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {previewTarget?.type === "block" && (
                  <div className="rounded-xl border border-[#263244] bg-[#131922] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-400 font-mono">
                          bloco · {previewTarget.data.id}
                        </div>
                        <h3 className="text-xl font-semibold text-white mt-0.5">
                          {previewTarget.data.displayName}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {previewTarget.data.description}
                        </p>
                      </div>
                      <PixelSpriteThumb
                        sprite={previewTarget.data.sprite}
                        size={72}
                        alt={previewTarget.data.displayName}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#222C3C]">
                      <div>
                        <div className="text-xs text-slate-400">Dureza</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.hardness}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Luminosidade</div>
                        <div className="text-base font-mono font-semibold text-white tabular-nums">
                          {previewTarget.data.lightLevel} / 15
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Asset Gallery Summary */}
                <div className="rounded-xl border border-[#263244] bg-[#131922] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Cpu className="w-4 h-4 text-emerald-400" />
                      Texturas PNG Geradas
                    </div>
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      {visualDesign.creatures.length} mobs · {visualDesign.items.length}{" "}
                      itens · {visualDesign.blocks.length} blocos
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {visualDesign.creatures.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedPreviewKey(`creature:${c.id}`)}
                        title={c.displayName}
                        className="cursor-pointer"
                      >
                        <CreatureSkinThumb creature={c} size={48} />
                      </button>
                    ))}
                    {visualDesign.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedPreviewKey(`item:${item.id}`)}
                        title={item.displayName}
                        className="cursor-pointer"
                      >
                        <PixelSpriteThumb
                          sprite={item.sprite}
                          size={48}
                          alt={item.displayName}
                        />
                      </button>
                    ))}
                    {visualDesign.blocks.map((block) => (
                      <button
                        key={block.id}
                        type="button"
                        onClick={() => setSelectedPreviewKey(`block:${block.id}`)}
                        title={block.displayName}
                        className="cursor-pointer"
                      >
                        <PixelSpriteThumb
                          sprite={block.sprite}
                          size={48}
                          alt={block.displayName}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3: GENERATED CODE & READY-TO-PLAY DOWNLOAD */}
        {stage === "code" && generatedBundle && visualDesign && (
          <CodeExplorer
            bundle={generatedBundle}
            design={visualDesign}
            onBackToVisual={() => setStage("visual")}
          />
        )}
      </main>
    </div>
  );
}
