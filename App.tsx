import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  Code2,
  FastForward,
  FunctionSquare,
  GripVertical,
  Lightbulb,
  Lock,
  Map,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  StepForward,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";

type Mode = "player" | "dev";
type Screen = "menu" | "levels" | "game";
type Area = "main" | "fn";

type Inst = {
  id: string;
  arg?: number;
  target?: number;
  count?: number;
};

type Command = {
  id: string;
  label: string;
  glyph: string;
  short: string;
  desc: string;
  needsSlot?: boolean;
  needsReg?: boolean;
  needsTarget?: boolean;
  needsCount?: boolean;
};

type Level = {
  id: number | string;
  title: string;
  subtitle: string;
  story: string;
  theme: "office" | "factory" | "lab";
  input: number[];
  expected: number[];
  floorInit: Array<number | null>;
  floorSize: number;
  unlocks: string[];
  starter: Inst[];
  functionA: Inst[];
  hint: string;
  maxLinesGold: number;
  maxStepsGold: number;
};

type Runtime = {
  pc: number;
  source: Area;
  callStack: Array<{ source: Area; pc: number }>;
  input: number[];
  output: number[];
  floor: Array<number | null>;
  regs: Array<number | null>;
  carry: number | null;
  steps: number;
  finished: boolean;
  error: string;
  message: string;
  robotPos: string;
  trace: Record<string, number>;
  loopWarning: string;
  repeat: null | { source: Area; line: number; left: number };
};

function Button({
  children,
  className = "",
  variant = "default",
  size = "md",
  ...props
}: any) {
  const variants: Record<string, string> = {
    default: "bg-cyan-500 hover:bg-cyan-400 text-slate-950",
    secondary: "bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700",
    danger: "bg-red-600 hover:bg-red-500 text-white",
    gold: "bg-amber-400 hover:bg-amber-300 text-slate-950",
    ghost: "bg-transparent hover:bg-slate-800 text-slate-100",
  };

  const sizes: Record<string, string> = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-3 text-base",
  };

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-black transition disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

function Card({ children, className = "" }: any) {
  return <div className={`rounded-3xl border shadow-2xl ${className}`}>{children}</div>;
}

function CardContent({ children, className = "" }: any) {
  return <div className={className}>{children}</div>;
}

const THEMES: Record<string, any> = {
  office: {
    name: "Escritório",
    bg: "from-slate-950 via-slate-900 to-blue-950",
    card: "bg-slate-900/95 border-slate-700",
  },
  factory: {
    name: "Fábrica",
    bg: "from-zinc-950 via-stone-900 to-amber-950",
    card: "bg-zinc-900/95 border-amber-900/70",
  },
  lab: {
    name: "Laboratório",
    bg: "from-slate-950 via-indigo-950 to-emerald-950",
    card: "bg-indigo-950/70 border-emerald-700/60",
  },
};

const COMMANDS: Command[] = [
  { id: "INBOX", label: "COLETAR", glyph: "⬇️", short: "IN", desc: "Pega o próximo valor da entrada." },
  { id: "OUTBOX", label: "ENTREGAR", glyph: "⬆️", short: "OUT", desc: "Entrega o valor carregado na saída." },
  { id: "COPYTO", label: "GUARDAR", glyph: "📦", short: "TO", needsSlot: true, desc: "Guarda o valor carregado em um bloco." },
  { id: "COPYFROM", label: "PEGAR BLOCO", glyph: "⬆️", short: "FROM", needsSlot: true, desc: "Pega o valor de um bloco." },
  { id: "ADD", label: "SOMAR BLOCO", glyph: "➕", short: "+", needsSlot: true, desc: "Soma um bloco ao valor carregado." },
  { id: "SUB", label: "SUBTRAIR BLOCO", glyph: "➖", short: "-", needsSlot: true, desc: "Subtrai um bloco do valor carregado." },
  { id: "STOREG", label: "SALVAR R", glyph: "💾", short: "R=", needsReg: true, desc: "Salva o valor no registrador R0/R1." },
  { id: "LOADREG", label: "LER R", glyph: "📟", short: "R", needsReg: true, desc: "Lê um registrador para a mão." },
  { id: "JUMP", label: "SALTAR", glyph: "↪️", short: "JMP", needsTarget: true, desc: "Salta para uma linha." },
  { id: "JUMPZ", label: "SE ZERO", glyph: "⭕", short: "JZ", needsTarget: true, desc: "Salta se o valor carregado for zero." },
  { id: "REPEAT", label: "REPETIR", glyph: "🔁", short: "REP", needsCount: true, desc: "Repete a próxima linha N vezes." },
  { id: "CALLF", label: "CHAMAR FUNÇÃO", glyph: "ƒ", short: "CALL", desc: "Executa a Função A." },
  { id: "RET", label: "RETORNAR", glyph: "↩️", short: "RET", desc: "Retorna da Função A." },
];

const BASIC = ["INBOX", "OUTBOX"];
const MEMORY = [...BASIC, "COPYTO", "COPYFROM", "ADD", "SUB", "STOREG", "LOADREG"];
const FLOW = [...MEMORY, "JUMP", "JUMPZ"];
const ADV = [...FLOW, "REPEAT", "CALLF", "RET"];

const LEVELS: Level[] = [
  {
    id: 1,
    title: "Correio de Entrada",
    subtitle: "Entregue tudo, na mesma ordem.",
    story: "Primeiro contato com o robô.",
    theme: "office",
    input: [4, 8, 15, 16],
    expected: [4, 8, 15, 16],
    floorInit: [null, null, null, null],
    floorSize: 4,
    unlocks: BASIC,
    starter: [{ id: "INBOX" }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Use COLETAR e ENTREGAR.",
    maxLinesGold: 2,
    maxStepsGold: 8,
  },
  {
    id: 2,
    title: "Duplicador",
    subtitle: "Entregue o dobro de cada número.",
    story: "Use memória para somar o valor com ele mesmo.",
    theme: "factory",
    input: [1, 3, 5, -2],
    expected: [2, 6, 10, -4],
    floorInit: [null, null, null, null],
    floorSize: 4,
    unlocks: ["INBOX", "OUTBOX", "COPYTO", "COPYFROM", "ADD"],
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde no bloco 0, some bloco 0 e entregue.",
    maxLinesGold: 4,
    maxStepsGold: 16,
  },
  {
    id: 3,
    title: "Somador de Pares",
    subtitle: "Some os números de dois em dois.",
    story: "Cada par vira uma soma.",
    theme: "office",
    input: [7, 2, 10, -3, 4, 4],
    expected: [9, 7, 8],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: MEMORY,
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde o primeiro, colete o segundo, some e entregue.",
    maxLinesGold: 5,
    maxStepsGold: 18,
  },
  {
    id: 4,
    title: "Subtração em Lote",
    subtitle: "Receba A e B. Entregue B - A.",
    story: "A ordem dos valores importa.",
    theme: "factory",
    input: [5, 9, 8, 3, -2, 7, 10, 10],
    expected: [4, -5, 9, 0],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: MEMORY,
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "SUB", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde A. Colete B. Subtraia A.",
    maxLinesGold: 5,
    maxStepsGold: 24,
  },
  {
    id: 5,
    title: "Eco Duplo",
    subtitle: "Entregue cada número duas vezes.",
    story: "Uma entrada gera duas saídas iguais.",
    theme: "office",
    input: [6, -1, 0, 9],
    expected: [6, 6, -1, -1, 0, 0, 9, 9],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: MEMORY,
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde antes de entregar, depois recupere.",
    maxLinesGold: 5,
    maxStepsGold: 24,
  },
  {
    id: 6,
    title: "Caça ao Zero",
    subtitle: "Entregue apenas os zeros.",
    story: "Ignore qualquer valor diferente de zero.",
    theme: "lab",
    input: [3, 0, 8, 0, -1, 0],
    expected: [0, 0, 0],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: FLOW,
    starter: [{ id: "INBOX" }, { id: "JUMPZ", target: 3 }, { id: "JUMP", target: 0 }, { id: "OUTBOX" }, { id: "JUMP", target: 0 }],
    functionA: [],
    hint: "Use SE ZERO para saltar até ENTREGAR.",
    maxLinesGold: 5,
    maxStepsGold: 28,
  },
  {
    id: 7,
    title: "Ignorar Zeros",
    subtitle: "Entregue tudo, menos zero.",
    story: "Agora o filtro é inverso.",
    theme: "lab",
    input: [0, 5, 0, -3, 9, 0, 2],
    expected: [5, -3, 9, 2],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: FLOW,
    starter: [{ id: "INBOX" }, { id: "JUMPZ", target: 3 }, { id: "OUTBOX" }, { id: "JUMP", target: 0 }],
    functionA: [],
    hint: "Se for zero, pule a entrega.",
    maxLinesGold: 5,
    maxStepsGold: 34,
  },
  {
    id: 8,
    title: "Troca de Pares",
    subtitle: "Receba A e B. Entregue B e A.",
    story: "Inverta cada par.",
    theme: "office",
    input: [1, 9, 4, 7, -2, 5],
    expected: [9, 1, 7, 4, 5, -2],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: FLOW,
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde A, entregue B, recupere A.",
    maxLinesGold: 6,
    maxStepsGold: 24,
  },
  {
    id: 9,
    title: "Triplicador",
    subtitle: "Entregue o triplo.",
    story: "Use repetição para otimizar.",
    theme: "factory",
    input: [2, 4, -1, 7],
    expected: [6, 12, -3, 21],
    floorInit: [null, null, null, null, null],
    floorSize: 5,
    unlocks: [...FLOW, "REPEAT"],
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "REPEAT", count: 2 }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde e some duas vezes.",
    maxLinesGold: 5,
    maxStepsGold: 24,
  },
  {
    id: 10,
    title: "Soma de Trincas",
    subtitle: "Some os números de três em três.",
    story: "Acumule os valores.",
    theme: "office",
    input: [1, 2, 3, 10, -5, 4, 7, 7, 7],
    expected: [6, 9, 21],
    floorInit: [null, null, null, null, null, null],
    floorSize: 6,
    unlocks: [...FLOW, "REPEAT"],
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "ADD", arg: 0 }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Acumule no bloco 0.",
    maxLinesGold: 8,
    maxStepsGold: 30,
  },
  {
    id: 11,
    title: "Diferença Zerada",
    subtitle: "Entregue apenas diferenças zero.",
    story: "Compare pares iguais.",
    theme: "lab",
    input: [4, 4, 7, 2, 9, 9, -1, -1, 8, 3],
    expected: [0, 0, 0],
    floorInit: [null, null, null, null, null, null],
    floorSize: 6,
    unlocks: [...FLOW, "REPEAT"],
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "SUB", arg: 0 }, { id: "JUMPZ", target: 6 }, { id: "JUMP", target: 0 }, { id: "OUTBOX" }, { id: "JUMP", target: 0 }],
    functionA: [],
    hint: "Calcule B - A. Entregue só se der zero.",
    maxLinesGold: 8,
    maxStepsGold: 45,
  },
  {
    id: 12,
    title: "Rotina Reutilizável",
    subtitle: "Use a Função A para dobrar.",
    story: "Funções ajudam a reduzir repetição.",
    theme: "factory",
    input: [2, 5, 3, -4],
    expected: [4, 10, 6, -8],
    floorInit: [null, null, null, null, null, null],
    floorSize: 6,
    unlocks: ADV,
    starter: [{ id: "INBOX" }, { id: "CALLF" }, { id: "OUTBOX" }],
    functionA: [{ id: "COPYTO", arg: 0 }, { id: "ADD", arg: 0 }, { id: "RET" }],
    hint: "Coloque a duplicação na Função A.",
    maxLinesGold: 6,
    maxStepsGold: 28,
  },
  {
    id: 13,
    title: "Dois Estágios",
    subtitle: "Entregue 2x e depois 3x.",
    story: "Uma entrada, duas transformações.",
    theme: "factory",
    input: [2, -1, 4],
    expected: [4, 6, -2, -3, 8, 12],
    floorInit: [null, null, null, null, null, null],
    floorSize: 6,
    unlocks: ADV,
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 0 }, { id: "REPEAT", count: 2 }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde o original para reutilizar.",
    maxLinesGold: 8,
    maxStepsGold: 36,
  },
  {
    id: 14,
    title: "Reversor de Quatro",
    subtitle: "Receba 4 e entregue invertido.",
    story: "Use vários blocos.",
    theme: "office",
    input: [1, 2, 3, 4],
    expected: [4, 3, 2, 1],
    floorInit: [null, null, null, null, null, null],
    floorSize: 6,
    unlocks: ADV,
    starter: [{ id: "INBOX" }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "COPYTO", arg: 1 }, { id: "INBOX" }, { id: "COPYTO", arg: 2 }, { id: "INBOX" }, { id: "COPYTO", arg: 3 }, { id: "COPYFROM", arg: 3 }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 2 }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 1 }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 0 }, { id: "OUTBOX" }],
    functionA: [],
    hint: "Guarde nos blocos 0 a 3, depois leia ao contrário.",
    maxLinesGold: 16,
    maxStepsGold: 16,
  },
  {
    id: 15,
    title: "Contador de Zeros",
    subtitle: "Entregue quantos zeros existem.",
    story: "Use contador e constante.",
    theme: "lab",
    input: [0, 5, 0, 3, 0, 8],
    expected: [3],
    floorInit: [0, 1, null, null, null, null],
    floorSize: 6,
    unlocks: ADV,
    starter: [{ id: "INBOX" }, { id: "JUMPZ", target: 3 }, { id: "JUMP", target: 0 }, { id: "COPYFROM", arg: 0 }, { id: "ADD", arg: 1 }, { id: "COPYTO", arg: 0 }, { id: "JUMP", target: 0 }],
    functionA: [],
    hint: "Bloco 0 é contador. Bloco 1 é constante 1.",
    maxLinesGold: 18,
    maxStepsGold: 60,
  },
  {
    id: 16,
    title: "Pipeline Final",
    subtitle: "Ignore zeros. Para cada par restante, entregue soma e diferença.",
    story: "Mistura filtro, pares e aritmética.",
    theme: "lab",
    input: [2, 3, 0, 5, 5, 0, -1, 4],
    expected: [5, 1, 10, 0, 3, 5],
    floorInit: [null, null, null, null, null, null],
    floorSize: 6,
    unlocks: ADV,
    starter: [{ id: "INBOX" }, { id: "JUMPZ", target: 0 }, { id: "COPYTO", arg: 0 }, { id: "INBOX" }, { id: "JUMPZ", target: 3 }, { id: "COPYTO", arg: 1 }, { id: "ADD", arg: 0 }, { id: "OUTBOX" }, { id: "COPYFROM", arg: 1 }, { id: "SUB", arg: 0 }, { id: "OUTBOX" }, { id: "JUMP", target: 0 }],
    functionA: [],
    hint: "Ignore zeros. Guarde A e B para calcular A+B e B-A.",
    maxLinesGold: 22,
    maxStepsGold: 80,
  },
];

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function metaOf(id: string): Command {
  return COMMANDS.find((c) => c.id === id) || COMMANDS[0];
}

function formatValue(v: number | null | undefined) {
  return v === null || v === undefined ? "·" : String(v);
}

function commandLabel(inst: Inst) {
  const c = metaOf(inst.id);
  if (c.needsSlot) return `${c.label} ${inst.arg ?? 0}`;
  if (c.needsReg) return `${c.label}${inst.arg ?? 0}`;
  if (c.needsTarget) return `${c.label} ${(inst.target ?? 0) + 1}`;
  if (c.needsCount) return `${c.label} ${inst.count ?? 2}x`;
  return c.label;
}

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem("tech-puzzle-save-v5") || "{}");
  } catch {
    return {};
  }
}

function writeSaved(save: any) {
  localStorage.setItem("tech-puzzle-save-v5", JSON.stringify(save));
}

function initialRuntime(level: Level): Runtime {
  return {
    pc: 0,
    source: "main",
    callStack: [],
    input: [...level.input],
    output: [],
    floor: [...level.floorInit],
    regs: [null, null],
    carry: null,
    steps: 0,
    finished: false,
    error: "",
    message: "Pronto para executar.",
    robotPos: "center",
    trace: {},
    loopWarning: "",
    repeat: null,
  };
}

function currentProgram(source: Area, program: Inst[], fn: Inst[]) {
  return source === "fn" ? fn : program;
}

function advance(rt: Runtime, program: Inst[], fn: Inst[]) {
  const list = currentProgram(rt.source, program, fn);

  if (rt.repeat && rt.repeat.source === rt.source && rt.repeat.line === rt.pc && rt.repeat.left > 1) {
    rt.repeat = { ...rt.repeat, left: rt.repeat.left - 1 };
    return;
  }

  if (rt.repeat && rt.repeat.source === rt.source && rt.repeat.line === rt.pc && rt.repeat.left <= 1) {
    rt.repeat = null;
  }

  rt.pc += 1;

  if (rt.source === "fn" && rt.pc >= fn.length) {
    const back = rt.callStack.pop();
    if (back) {
      rt.source = back.source;
      rt.pc = back.pc;
    } else {
      rt.finished = true;
      rt.message = "Função terminou sem retorno.";
    }
    return;
  }

  if (rt.source === "main" && rt.pc >= list.length) {
    rt.finished = true;
    rt.message = "Programa terminou.";
  }
}

function detectLoop(rt: Runtime) {
  const key = `${rt.source}|${rt.pc}|${rt.input.length}|${rt.output.length}|${rt.carry}|${rt.floor.join("/")}|${rt.regs.join("/")}`;
  const amount = (rt.trace[key] || 0) + 1;
  rt.trace = { ...rt.trace, [key]: amount };

  if (amount > 8) rt.loopWarning = "Possível loop detectado.";
  if (amount > 18) rt.error = "Loop provável. Execução interrompida.";
}

function simulateStep(
  state: Runtime,
  level: Level,
  program: Inst[],
  fn: Inst[],
  sound: (kind: string) => void
): Runtime {
  if (state.finished || state.error) return state;

  const list = currentProgram(state.source, program, fn);
  if (state.pc < 0 || state.pc >= list.length) {
    return { ...state, finished: true, message: "Programa terminou." };
  }

  const inst = list[state.pc];
  const rt: Runtime = {
    ...state,
    input: [...state.input],
    output: [...state.output],
    floor: [...state.floor],
    regs: [...state.regs],
    callStack: [...state.callStack],
    steps: state.steps + 1,
    message: "",
  };

  const needCarry = () => {
    if (rt.carry === null || rt.carry === undefined) {
      rt.error = "O robô tentou usar as mãos vazias.";
      sound("error");
      return false;
    }
    return true;
  };

  const needSlot = (slot: number) => {
    if (slot < 0 || slot >= level.floorSize) {
      rt.error = `Bloco ${slot} não existe.`;
      sound("error");
      return false;
    }
    return true;
  };

  switch (inst.id) {
    case "INBOX": {
      rt.robotPos = "inbox";
      if (rt.input.length === 0) {
        rt.finished = true;
        rt.message = "Entrada vazia. Programa encerrado.";
        return rt;
      }
      rt.carry = rt.input.shift() ?? null;
      sound("pick");
      advance(rt, program, fn);
      break;
    }
    case "OUTBOX": {
      rt.robotPos = "outbox";
      if (!needCarry()) return rt;
      rt.output.push(rt.carry as number);
      rt.carry = null;
      sound("drop");
      advance(rt, program, fn);
      break;
    }
    case "COPYTO": {
      const slot = inst.arg ?? 0;
      rt.robotPos = `floor-${slot}`;
      if (!needCarry() || !needSlot(slot)) return rt;
      rt.floor[slot] = rt.carry;
      sound("store");
      advance(rt, program, fn);
      break;
    }
    case "COPYFROM": {
      const slot = inst.arg ?? 0;
      rt.robotPos = `floor-${slot}`;
      if (!needSlot(slot)) return rt;
      if (rt.floor[slot] === null || rt.floor[slot] === undefined) {
        rt.error = `O bloco ${slot} está vazio.`;
        sound("error");
        return rt;
      }
      rt.carry = rt.floor[slot];
      sound("pick");
      advance(rt, program, fn);
      break;
    }
    case "ADD": {
      const slot = inst.arg ?? 0;
      rt.robotPos = `floor-${slot}`;
      if (!needCarry() || !needSlot(slot)) return rt;
      if (rt.floor[slot] === null || rt.floor[slot] === undefined) {
        rt.error = `O bloco ${slot} está vazio.`;
        sound("error");
        return rt;
      }
      rt.carry = (rt.carry as number) + (rt.floor[slot] as number);
      sound("math");
      advance(rt, program, fn);
      break;
    }
    case "SUB": {
      const slot = inst.arg ?? 0;
      rt.robotPos = `floor-${slot}`;
      if (!needCarry() || !needSlot(slot)) return rt;
      if (rt.floor[slot] === null || rt.floor[slot] === undefined) {
        rt.error = `O bloco ${slot} está vazio.`;
        sound("error");
        return rt;
      }
      rt.carry = (rt.carry as number) - (rt.floor[slot] as number);
      sound("math");
      advance(rt, program, fn);
      break;
    }
    case "STOREG": {
      const reg = Math.max(0, Math.min(1, inst.arg ?? 0));
      rt.robotPos = `reg-${reg}`;
      if (!needCarry()) return rt;
      rt.regs[reg] = rt.carry;
      sound("store");
      advance(rt, program, fn);
      break;
    }
    case "LOADREG": {
      const reg = Math.max(0, Math.min(1, inst.arg ?? 0));
      rt.robotPos = `reg-${reg}`;
      if (rt.regs[reg] === null || rt.regs[reg] === undefined) {
        rt.error = `Registrador R${reg} está vazio.`;
        sound("error");
        return rt;
      }
      rt.carry = rt.regs[reg];
      sound("pick");
      advance(rt, program, fn);
      break;
    }
    case "JUMP": {
      rt.pc = Math.max(0, Math.min(list.length - 1, inst.target ?? 0));
      sound("jump");
      break;
    }
    case "JUMPZ": {
      if (!needCarry()) return rt;
      rt.pc = rt.carry === 0 ? Math.max(0, Math.min(list.length - 1, inst.target ?? 0)) : rt.pc + 1;
      sound("jump");
      break;
    }
    case "REPEAT": {
      const line = rt.pc + 1;
      if (line >= list.length) {
        rt.error = "REPETIR precisa ter uma linha depois.";
        sound("error");
        return rt;
      }
      rt.repeat = { source: rt.source, line, left: Math.max(1, inst.count ?? 2) };
      rt.pc = line;
      sound("jump");
      break;
    }
    case "CALLF": {
      if (fn.length === 0) {
        rt.error = "Função A está vazia.";
        sound("error");
        return rt;
      }
      rt.callStack.push({ source: rt.source, pc: rt.pc + 1 });
      rt.source = "fn";
      rt.pc = 0;
      sound("jump");
      break;
    }
    case "RET": {
      const back = rt.callStack.pop();
      if (!back) {
        rt.finished = true;
        rt.message = "Retorno sem chamada. Programa encerrado.";
      } else {
        rt.source = back.source;
        rt.pc = back.pc;
      }
      sound("jump");
      break;
    }
    default:
      rt.error = "Comando desconhecido.";
      sound("error");
  }

  if (rt.output.length > level.expected.length + 5) {
    rt.error = "A saída ficou grande demais.";
  }

  if (rt.steps > 500) {
    rt.error = "Limite de 500 passos atingido.";
  }

  detectLoop(rt);
  return rt;
}

function medalFor(won: boolean, program: Inst[], fn: Inst[], rt: Runtime, level: Level) {
  if (!won) return null;
  const lines = program.length + fn.length;
  if (lines <= level.maxLinesGold && rt.steps <= level.maxStepsGold) return "Ouro";
  if (lines <= level.maxLinesGold + 3 && rt.steps <= level.maxStepsGold + 10) return "Prata";
  return "Bronze";
}

function medalRank(m: string | null) {
  if (m === "Ouro") return 3;
  if (m === "Prata") return 2;
  if (m === "Bronze") return 1;
  return 0;
}

function parseNumbers(text: string) {
  return text
    .split(/[ ,;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => !Number.isNaN(n));
}

export default function App() {
  const [saved, setSaved] = useState<any>(() => readSaved());
  const [customLevels, setCustomLevels] = useState<Level[]>(() => readSaved().customLevels || []);
  const [gameMode, setGameMode] = useState<Mode>(saved.gameMode || "player");
  const [screen, setScreen] = useState<Screen>("menu");
  const isDevMode = gameMode === "dev";

  const campaign = useMemo(
    () => (isDevMode ? [...LEVELS, ...customLevels] : LEVELS),
    [isDevMode, customLevels]
  );

  const [levelIndex, setLevelIndex] = useState(saved.levelIndex || 0);
  const safeLevelIndex = Math.min(levelIndex, Math.max(0, campaign.length - 1));
  const level = campaign[safeLevelIndex] || LEVELS[0];
  const theme = THEMES[level.theme] || THEMES.office;
  const saveSlot = `${gameMode}-${level.id}`;

  const [program, setProgram] = useState<Inst[]>(
    clone(saved.programs?.[saveSlot]?.program || (isDevMode ? level.starter : []))
  );
  const [functionA, setFunctionA] = useState<Inst[]>(
    clone(saved.programs?.[saveSlot]?.functionA || (isDevMode ? level.functionA : []))
  );
  const [runtime, setRuntime] = useState<Runtime>(() => initialRuntime(level));
  const [editorTarget, setEditorTarget] = useState<Area>("main");
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(520);
  const [soundOn, setSoundOn] = useState(saved.soundOn ?? true);
  const [showHint, setShowHint] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [editorTitle, setEditorTitle] = useState("Minha Fase");
  const [editorInput, setEditorInput] = useState("1 2 3");
  const [editorExpected, setEditorExpected] = useState("2 4 6");
  const [tutorial, setTutorial] = useState(0);

  const timer = useRef<any>(null);
  const audioRef = useRef<any>(null);

  const activeList = editorTarget === "main" ? program : functionA;
  const setActiveList = editorTarget === "main" ? setProgram : setFunctionA;
  const currentProgress = saved.progress || {};
  const unlockedHighest = isDevMode ? campaign.length : Math.max(1, saved.unlockedHighest || 1);
  const unlockedCommands = new Set(isDevMode ? COMMANDS.map((c) => c.id) : level.unlocks);

  const won =
    runtime.finished &&
    !runtime.error &&
    JSON.stringify(runtime.output) === JSON.stringify(level.expected);
  const wrong = runtime.finished && !runtime.error && !won;
  const medal = medalFor(won, program, functionA, runtime, level);

  function playSound(kind: string) {
    if (!soundOn) return;

    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!audioRef.current) audioRef.current = new AudioCtx();

      const ctx = audioRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const map: Record<string, [number, number]> = {
        pick: [440, 0.05],
        drop: [250, 0.06],
        store: [520, 0.05],
        math: [700, 0.04],
        jump: [330, 0.05],
        error: [90, 0.16],
      };

      const [freq, dur] = map[kind] || [180, 0.03];
      osc.type = kind === "error" ? "sawtooth" : "square";
      osc.frequency.value = freq;
      gain.gain.value = 0.035;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Som opcional.
    }
  }

  function saveAll(extra: any = {}) {
    const next = {
      ...saved,
      ...extra,
      gameMode,
      soundOn,
      levelIndex: safeLevelIndex,
      customLevels,
      programs: {
        ...(saved.programs || {}),
        [saveSlot]: { program, functionA },
      },
    };

    setSaved(next);
    writeSaved(next);
  }

  useEffect(() => {
    if (safeLevelIndex !== levelIndex) setLevelIndex(safeLevelIndex);
  }, [safeLevelIndex, levelIndex]);

  useEffect(() => {
    const fresh = readSaved();
    const slot = `${gameMode}-${level.id}`;

    setProgram(clone(fresh.programs?.[slot]?.program || (isDevMode ? level.starter : [])));
    setFunctionA(clone(fresh.programs?.[slot]?.functionA || (isDevMode ? level.functionA : [])));
    setRuntime(initialRuntime(level));
    setSelectedLine(null);
    setRunning(false);
    setShowHint(false);
    setEditorTarget("main");
  }, [level.id, gameMode, isDevMode]);

  useEffect(() => {
    if (!running) return;

    if (runtime.finished || runtime.error) {
      setRunning(false);
      return;
    }

    timer.current = setTimeout(() => step(), speed);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, runtime, speed]);

  useEffect(() => {
    if (won && medal && !isDevMode) {
      const old = currentProgress[level.id] || null;
      const better = medalRank(medal) > medalRank(old);
      const nextUnlocked = Math.max(unlockedHighest, Math.min(campaign.length, safeLevelIndex + 2));

      if (better || nextUnlocked !== unlockedHighest) {
        saveAll({
          unlockedHighest: nextUnlocked,
          progress: { ...currentProgress, [level.id]: better ? medal : old },
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won, medal, isDevMode]);

  function resetRuntime() {
    setRuntime(initialRuntime(level));
    setRunning(false);
  }

  function step() {
    setRuntime((old) => simulateStep(old, level, program, functionA, playSound));
  }

  function makeInst(cmd: Command): Inst {
    const inst: Inst = { id: cmd.id };
    if (cmd.needsSlot || cmd.needsReg) inst.arg = 0;
    if (cmd.needsTarget) inst.target = 0;
    if (cmd.needsCount) inst.count = 2;
    return inst;
  }

  function addCommand(cmd: Command) {
    setActiveList((list) => {
      const next = [...list];
      const index = selectedLine === null ? next.length : selectedLine + 1;
      next.splice(index, 0, makeInst(cmd));
      return next;
    });
    resetRuntime();
  }

  function updateInstruction(index: number, patch: Partial<Inst>) {
    setActiveList((list) => list.map((inst, i) => (i === index ? { ...inst, ...patch } : inst)));
    resetRuntime();
  }

  function removeInstruction(index: number) {
    setActiveList((list) => list.filter((_, i) => i !== index));
    setSelectedLine(null);
    resetRuntime();
  }

  function moveInstruction(index: number, dir: number) {
    setActiveList((list) => {
      const next = [...list];
      const target = index + dir;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    resetRuntime();
  }

  function onDragStartCommand(e: React.DragEvent, id: string) {
    e.dataTransfer.setData("text/plain", `cmd:${id}`);
  }

  function onDragStartLine(e: React.DragEvent, index: number) {
    e.dataTransfer.setData("text/plain", `line:${index}`);
  }

  function onDropProgram(e: React.DragEvent) {
    e.preventDefault();
    const data = e.dataTransfer.getData("text/plain");

    if (data.startsWith("cmd:")) {
      addCommand(metaOf(data.slice(4)));
    }
  }

  function onDropLine(e: React.DragEvent, targetIndex: number) {
    e.preventDefault();
    const data = e.dataTransfer.getData("text/plain");

    if (data.startsWith("cmd:")) {
      const inst = makeInst(metaOf(data.slice(4)));
      setActiveList((list) => {
        const next = [...list];
        next.splice(targetIndex, 0, inst);
        return next;
      });
    }

    if (data.startsWith("line:")) {
      const from = Number(data.slice(5));
      setActiveList((list) => {
        const next = [...list];
        const [item] = next.splice(from, 1);
        next.splice(targetIndex, 0, item);
        return next;
      });
    }

    resetRuntime();
  }

  function createCustomLevel() {
    const input = parseNumbers(editorInput);
    const expected = parseNumbers(editorExpected);
    if (!input.length || !expected.length) return;

    const newLevel: Level = {
      id: `custom-${Date.now()}`,
      title: editorTitle || "Minha Fase",
      subtitle: "Fase criada no editor.",
      story: "Fase personalizada para testes.",
      theme: "lab",
      input,
      expected,
      floorInit: [null, null, null, null, null, null],
      floorSize: 6,
      unlocks: COMMANDS.map((c) => c.id),
      starter: [{ id: "INBOX" }, { id: "OUTBOX" }],
      functionA: [],
      hint: "Fase personalizada.",
      maxLinesGold: 6,
      maxStepsGold: 30,
    };

    const nextCustom = [...customLevels, newLevel];
    setCustomLevels(nextCustom);
    setGameMode("dev");
    setLevelIndex(LEVELS.length + nextCustom.length - 1);

    const nextSave = {
      ...saved,
      customLevels: nextCustom,
      gameMode: "dev",
      unlockedHighest: LEVELS.length + nextCustom.length,
    };

    setSaved(nextSave);
    writeSaved(nextSave);
    setShowEditor(false);
    setScreen("levels");
  }

  function editorModal() {
    if (!showEditor || !isDevMode) return null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
        <Card className={`${theme.card} w-full max-w-3xl`}>
          <CardContent className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xl font-black">
                <Wrench size={20} /> Editor de fases
              </div>
              <Button variant="ghost" onClick={() => setShowEditor(false)}>
                Fechar
              </Button>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <input
                value={editorTitle}
                onChange={(e) => setEditorTitle(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 p-3"
                placeholder="Nome"
              />
              <input
                value={editorInput}
                onChange={(e) => setEditorInput(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 p-3"
                placeholder="Entrada: 1 2 3"
              />
              <input
                value={editorExpected}
                onChange={(e) => setEditorExpected(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 p-3"
                placeholder="Saída: 2 4 6"
              />
              <Button onClick={createCustomLevel}>
                <Plus size={17} /> Criar
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (screen === "menu") {
    return (
      <div className={`flex min-h-screen items-center justify-center bg-gradient-to-br ${theme.bg} p-4 text-slate-100`}>
        <Card className={`${theme.card} w-full max-w-6xl overflow-hidden`}>
          <CardContent className="grid gap-8 p-8 lg:grid-cols-[1.15fr_.85fr] lg:p-12">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-950/40 px-4 py-2 text-sm font-black uppercase tracking-widest text-cyan-200">
                <Bot size={18} /> RobôScript
              </div>

              <h1 className="mt-5 text-5xl font-black leading-none tracking-tight md:text-7xl">
                Tech Puzzle
              </h1>

              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-200">
                Programe um robô usando comandos visuais, resolva puzzles de lógica e avance pela campanha.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button
                  size="lg"
                  onClick={() => {
                    setGameMode("player");
                    setScreen("levels");
                  }}
                >
                  <Play size={20} /> Modo jogador
                </Button>

                <Button
                  size="lg"
                  variant="gold"
                  onClick={() => {
                    setGameMode("dev");
                    setScreen("levels");
                  }}
                >
                  <Wrench size={20} /> Modo desenvolvimento
                </Button>

                {isDevMode && (
                  <Button size="lg" variant="secondary" onClick={() => setShowEditor(true)}>
                    Editor
                  </Button>
                )}
              </div>

              <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-950/80 p-4 text-sm leading-relaxed text-slate-300">
                <b className="text-cyan-300">Modo jogador:</b> fases e comandos liberam progressivamente, sem soluções.
                <br />
                <b className="text-amber-300">Modo desenvolvimento:</b> tudo liberado, com respostas e editor.
              </div>
            </div>

            <div className="relative min-h-[360px] overflow-hidden rounded-[2rem] border border-slate-700 bg-slate-950/70 p-6">
              <div className="absolute left-6 top-6 rounded-2xl border border-slate-700 bg-slate-900 p-4">
                <div className="text-xs text-slate-400">Entrada</div>
                <div className="font-mono text-xl">[4, 8, 15]</div>
              </div>

              <div className="absolute right-6 top-6 rounded-2xl border border-emerald-700 bg-emerald-950/70 p-4">
                <div className="text-xs text-slate-300">Saída</div>
                <div className="font-mono text-xl">[?]</div>
              </div>

              <motion.div
                animate={{ x: [0, 90, -90, 0], y: [0, -18, 18, 0] }}
                transition={{ repeat: Infinity, duration: 5 }}
                className="absolute left-1/2 top-1/2 flex h-40 w-36 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-3xl border-4 border-slate-100 bg-gradient-to-b from-cyan-300 to-blue-600"
              >
                <Bot size={44} className="mb-2 text-slate-950" />
                <div className="rounded-xl bg-slate-950 px-5 py-2 text-3xl font-black">42</div>
              </motion.div>
            </div>
          </CardContent>
        </Card>
        {editorModal()}
      </div>
    );
  }

  if (screen === "levels") {
    return (
      <div className={`min-h-screen bg-gradient-to-br ${theme.bg} p-4 text-slate-100 md:p-6`}>
        <div className="mx-auto max-w-[1800px] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-black uppercase tracking-widest text-cyan-300">
                Campanha · {isDevMode ? "Modo desenvolvimento" : "Modo jogador"}
              </div>
              <h1 className="text-4xl font-black md:text-6xl">Seleção de fases</h1>
              <p className="mt-2 text-slate-300">
                {isDevMode ? "Tudo liberado para testar." : "Avance para liberar fases e comandos."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setScreen("menu")}>
                Menu
              </Button>
              <Button
                variant={gameMode === "player" ? "default" : "secondary"}
                onClick={() => setGameMode("player")}
              >
                Jogador
              </Button>
              <Button
                variant={gameMode === "dev" ? "gold" : "secondary"}
                onClick={() => setGameMode("dev")}
              >
                Dev
              </Button>
              <Button onClick={() => setScreen("game")}>
                <Play size={17} /> Jogar
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {campaign.map((l, i) => {
              const unlocked = isDevMode || i < unlockedHighest || i === 0;
              const medalSaved = currentProgress[l.id];

              return (
                <button
                  key={l.id}
                  disabled={!unlocked}
                  onClick={() => {
                    setLevelIndex(i);
                    setScreen("game");
                  }}
                  className={`min-h-[220px] rounded-3xl border p-5 text-left transition ${
                    i === safeLevelIndex
                      ? "border-cyan-400 bg-cyan-950/80"
                      : unlocked
                      ? "border-slate-700 bg-slate-900/90 hover:border-cyan-500"
                      : "border-slate-800 bg-slate-900/50 opacity-55"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-700 bg-slate-950">
                      {unlocked ? <Map size={24} className="text-cyan-300" /> : <Lock size={24} />}
                    </div>

                    <div className="text-xs text-slate-400">
                      {isDevMode ? "Dev" : medalSaved ? medalSaved : unlocked ? "Aberta" : "Bloqueada"}
                    </div>
                  </div>

                  <div className="mt-5 text-sm text-slate-400">Fase {i + 1}</div>
                  <div className="mt-1 text-2xl font-black">{l.title}</div>
                  <div className="mt-2 text-sm leading-relaxed text-slate-300">{l.subtitle}</div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs">
                      Tema: {THEMES[l.theme].name}
                    </span>
                    <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs">
                      Ouro: {l.maxLinesGold} linhas
                    </span>
                    {isDevMode && (
                      <span className="rounded-lg border border-amber-700 bg-amber-950 px-2 py-1 text-xs text-amber-200">
                        Resposta: [{l.expected.join(", ")}]
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-gradient-to-br ${theme.bg} p-4 text-slate-100 md:p-6`}>
      <div className="mx-auto max-w-[1800px] space-y-4">
        <header>
          <Card className={`${theme.card}`}>
            <CardContent className="p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-cyan-300">
                    <Code2 size={18} /> RobôScript · {isDevMode ? "Modo desenvolvimento" : "Modo jogador"}
                  </div>
                  <h1 className="mt-2 text-4xl font-black tracking-tight md:text-6xl">Tech Puzzle</h1>
                  <p className="mt-2 max-w-3xl text-lg leading-relaxed text-slate-200">
                    Programe o robô, observe a execução e otimize sua solução.
                  </p>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" onClick={() => setScreen("menu")}>Menu inicial</Button>
                  <Button variant="secondary" onClick={() => setScreen("levels")}><Map size={17} /> Fases</Button>
                  <Button variant={gameMode === "player" ? "default" : "secondary"} onClick={() => setGameMode("player")}>Jogador</Button>
                  <Button variant={gameMode === "dev" ? "gold" : "secondary"} onClick={() => setGameMode("dev")}>Dev</Button>
                  <Button variant="secondary" onClick={() => setSoundOn(!soundOn)}>
                    {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />} Som
                  </Button>
                  <Button variant="secondary" onClick={() => saveAll()}><Save size={17} /> Salvar</Button>
                  {isDevMode && <Button variant="gold" onClick={() => setShowEditor(true)}><Wrench size={17} /> Editor</Button>}
                </div>
              </div>
            </CardContent>
          </Card>
        </header>

        {isDevMode && showEditor && (
          <Card className={`${theme.card}`}>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-2 text-xl font-black">
                <Wrench size={20} /> Editor de fases
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <input value={editorTitle} onChange={(e) => setEditorTitle(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 p-3" placeholder="Nome" />
                <input value={editorInput} onChange={(e) => setEditorInput(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 p-3" placeholder="Entrada" />
                <input value={editorExpected} onChange={(e) => setEditorExpected(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 p-3" placeholder="Saída" />
                <Button onClick={createCustomLevel}><Plus size={17} /> Criar fase</Button>
              </div>
            </CardContent>
          </Card>
        )}

        <main className="grid gap-4 xl:grid-cols-[minmax(760px,1fr)_380px_300px]">
          <section className="space-y-4 xl:col-start-1 xl:row-start-1">
            <Card className={`${theme.card} overflow-hidden`}>
              <CardContent className="p-4 md:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-slate-400">Área de execução</div>
                    <div className="text-2xl font-black tracking-wide">
                      {runtime.source === "fn" ? "Função A" : "Principal"} · Linha {runtime.pc + 1} · Passo {runtime.steps}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => setRunning(!running)} disabled={runtime.finished || !!runtime.error}>
                      {running ? <Pause size={17} /> : <Play size={17} />} {running ? "Pausar" : "Executar"}
                    </Button>
                    <Button onClick={step} disabled={running || runtime.finished || !!runtime.error} variant="secondary">
                      <StepForward size={17} /> Passo
                    </Button>
                    <Button onClick={() => setSpeed(speed === 520 ? 170 : 520)} variant="secondary">
                      <FastForward size={17} /> {speed === 520 ? "Rápido" : "Normal"}
                    </Button>
                    <Button onClick={resetRuntime} variant="danger">
                      <RotateCcw size={17} /> Reiniciar
                    </Button>
                  </div>
                </div>

                <div className="relative min-h-[620px] overflow-hidden rounded-3xl border border-slate-700 bg-slate-950/70 p-6">
                  <div className="grid items-start gap-6 md:grid-cols-[1.15fr_220px_1.15fr]">
                    <div className="min-h-[210px] rounded-3xl border border-slate-700 bg-slate-950 p-6 shadow-inner">
                      <div className="mb-3 text-sm text-slate-400">Entrada restante</div>
                      <div className="flex flex-wrap gap-2">
                        {runtime.input.map((v, i) => (
                          <motion.div key={`${v}-${i}`} layout className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-600 bg-slate-800 text-2xl font-black">
                            {v}
                          </motion.div>
                        ))}
                        {runtime.input.length === 0 && <div className="italic text-slate-400">vazia</div>}
                      </div>
                    </div>

                    <div className="relative flex h-60 items-center justify-center">
                      <motion.div
                        animate={{
                          x: runtime.robotPos === "inbox" ? -220 : runtime.robotPos === "outbox" ? 220 : 0,
                          y: String(runtime.robotPos).startsWith("floor") ? 190 : String(runtime.robotPos).startsWith("reg") ? -40 : runtime.carry === null ? 12 : -8,
                          scale: runtime.error ? 1.06 : 1,
                        }}
                        transition={{ type: "spring", stiffness: 120, damping: 16 }}
                        className="relative z-20 flex h-48 w-40 flex-col items-center justify-center rounded-3xl border-4 border-slate-100 bg-gradient-to-b from-cyan-300 to-blue-600 shadow-2xl"
                      >
                        <Bot size={48} className="mb-3 text-slate-950" />
                        <div className="min-w-20 rounded-2xl bg-slate-950 px-5 py-3 text-center text-4xl font-black">
                          {formatValue(runtime.carry)}
                        </div>
                      </motion.div>
                    </div>

                    <div className="min-h-[210px] rounded-3xl border border-slate-700 bg-slate-950 p-6 shadow-inner">
                      <div className="mb-3 text-sm text-slate-400">Saída produzida</div>
                      <div className="flex flex-wrap gap-2">
                        {runtime.output.map((v, i) => (
                          <motion.div key={`${v}-${i}`} layout className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-700 bg-emerald-950 text-2xl font-black">
                            {v}
                          </motion.div>
                        ))}
                        {runtime.output.length === 0 && <div className="italic text-slate-400">nenhum item</div>}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-6">
                    {runtime.floor.map((v, i) => {
                      const hasValue = v !== null && v !== undefined;
                      const active = runtime.robotPos === `floor-${i}`;

                      return (
                        <motion.div
                          key={i}
                          layout
                          className={`rounded-3xl border p-5 text-center shadow-lg ${
                            active ? "ring-4 ring-cyan-300" : ""
                          } ${hasValue ? "border-cyan-500 bg-cyan-950/60" : "border-slate-700 bg-slate-900"}`}
                        >
                          <div className="text-xs uppercase tracking-widest text-slate-400">bloco</div>
                          <div className="text-xl font-black text-cyan-200">{i}</div>
                          <div className={`mt-3 flex h-28 items-center justify-center rounded-2xl border text-5xl font-black ${hasValue ? "border-cyan-400 bg-slate-950 text-white" : "border-slate-700 bg-slate-950 text-slate-600"}`}>
                            {formatValue(v)}
                          </div>
                          <div className="mt-2 text-xs text-slate-400">{hasValue ? "valor guardado" : "vazio"}</div>
                        </motion.div>
                      );
                    })}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {runtime.regs.map((v, i) => (
                      <div key={i} className={`rounded-2xl border p-6 ${runtime.robotPos === `reg-${i}` ? "border-purple-400 bg-purple-950 ring-4 ring-purple-300" : "border-slate-700 bg-slate-950"}`}>
                        <div className="text-sm text-slate-400">Registrador R{i}</div>
                        <div className="text-3xl font-black">{formatValue(v)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <AnimatePresence>
                  {(runtime.error || runtime.loopWarning || won || wrong || runtime.message) && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className={`mt-4 rounded-2xl border p-4 ${
                        runtime.error
                          ? "border-red-700 bg-red-950/50"
                          : runtime.loopWarning
                          ? "border-amber-700 bg-amber-950/50"
                          : won
                          ? "border-emerald-700 bg-emerald-950/50"
                          : wrong
                          ? "border-amber-700 bg-amber-950/50"
                          : "border-slate-700 bg-slate-950"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold">
                        {runtime.error || runtime.loopWarning || wrong ? <AlertTriangle size={18} /> : won ? <Trophy size={18} /> : <Lightbulb size={18} />}
                        {runtime.error ||
                          runtime.loopWarning ||
                          (won
                            ? `Perfeito! Medalha de ${medal}`
                            : wrong
                            ? `Programa terminou, mas a saída está diferente. Sua saída: [${runtime.output.join(", ")}]`
                            : runtime.message)}
                      </div>
                      {wrong && <div className="mt-2 text-sm text-slate-300">Saída correta: [{level.expected.join(", ")}]</div>}
                    </motion.div>
                  )}
                </AnimatePresence>
              </CardContent>
            </Card>

            <Card className={`${theme.card}`}>
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="text-xl font-black">Tutorial interativo</div>
                  <Button size="sm" variant="secondary" onClick={() => setTutorial(Math.min(tutorial + 1, 3))}>
                    Próximo
                  </Button>
                </div>
                <div className="rounded-2xl border border-slate-700 bg-slate-950 p-4 text-slate-200">
                  {[
                    "Arraste ou clique em comandos para montar o programa.",
                    "Use Executar ou Passo para observar o robô.",
                    "Guarde valores nos blocos do chão para criar lógica.",
                    "Use saltos, repetição e função quando forem desbloqueados.",
                  ][tutorial]}
                </div>
              </CardContent>
            </Card>
          </section>

          <Card className={`${theme.card} xl:col-start-2 xl:row-start-1`}>
            <CardContent className="p-4">
              <div className="mb-3 text-xl font-black tracking-wide">Comandos</div>
              <div className="max-h-[650px] space-y-2 overflow-auto pr-1">
                {COMMANDS.map((cmd) => {
                  const unlocked = unlockedCommands.has(cmd.id);

                  return (
                    <button
                      key={cmd.id}
                      draggable={unlocked}
                      disabled={!unlocked}
                      onDragStart={(e) => onDragStartCommand(e, cmd.id)}
                      onClick={() => unlocked && addCommand(cmd)}
                      className={`group w-full rounded-2xl border p-3 text-left transition ${
                        unlocked ? "border-slate-700 bg-slate-950 hover:bg-slate-800" : "border-slate-800 bg-slate-900 opacity-45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-lg font-black">{cmd.glyph} {cmd.label}</span>
                        <span className="rounded-lg bg-slate-800 px-2 py-1 font-mono text-[10px] text-cyan-300">
                          {unlocked ? cmd.short : "LOCK"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {unlocked ? cmd.desc : "Desbloqueie avançando na campanha."}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-950 p-4">
                <button onClick={() => setShowHint(!showHint)} className="flex items-center gap-2 text-sm font-bold text-amber-300">
                  <Lightbulb size={16} /> {showHint ? "Ocultar dica" : "Ver dica"}
                </button>
                {showHint && <p className="mt-2 text-sm leading-relaxed text-slate-200">{level.hint}</p>}
              </div>
            </CardContent>
          </Card>

          <Card className={`${theme.card} xl:col-start-3 xl:row-start-1`}>
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xl font-black tracking-wide">Programa</div>
                  <div className="text-xs text-slate-400">{program.length + functionA.length} linhas</div>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setActiveList([]);
                    resetRuntime();
                  }}
                >
                  <Trash2 size={15} />
                </Button>
              </div>

              <div className="mb-3 grid grid-cols-2 gap-2">
                <Button
                  variant={editorTarget === "main" ? "default" : "secondary"}
                  onClick={() => {
                    setEditorTarget("main");
                    setSelectedLine(null);
                  }}
                >
                  <Code2 size={16} /> Principal
                </Button>
                <Button
                  variant={editorTarget === "fn" ? "default" : "secondary"}
                  onClick={() => {
                    setEditorTarget("fn");
                    setSelectedLine(null);
                  }}
                >
                  <FunctionSquare size={16} /> Função A
                </Button>
              </div>

              <div onDragOver={(e) => e.preventDefault()} onDrop={onDropProgram} className="max-h-[650px] space-y-2 overflow-auto rounded-2xl border border-dashed border-slate-700 p-2 pr-1">
                {activeList.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-slate-400">
                    Arraste comandos para cá.
                  </div>
                )}

                {activeList.map((inst, i) => {
                  const meta = metaOf(inst.id);
                  const active = runtime.source === editorTarget && runtime.pc === i && !runtime.finished && !runtime.error;

                  return (
                    <motion.div
                      key={`${editorTarget}-${i}-${inst.id}`}
                      layout
                      draggable
                      title={commandLabel(inst)}
                      onDragStart={(e) => onDragStartLine(e, i)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => onDropLine(e, i)}
                      onClick={() => setSelectedLine(i)}
                      className={`cursor-pointer rounded-2xl border p-2 transition ${
                        active
                          ? "border-cyan-500 bg-cyan-950 shadow-lg shadow-cyan-950/50"
                          : selectedLine === i
                          ? "border-slate-500 bg-slate-800"
                          : "border-slate-700 bg-slate-950 hover:bg-slate-900"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <GripVertical size={14} className="text-slate-500" />
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 font-mono text-xs text-cyan-200">
                          {i + 1}
                        </div>
                        <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-2xl">
                          {meta.glyph}
                        </div>
                        <div className="ml-auto flex items-center gap-2 text-xs">
                          <button onClick={(e) => { e.stopPropagation(); moveInstruction(i, -1); }} className="text-slate-400 hover:text-white">↑</button>
                          <button onClick={(e) => { e.stopPropagation(); moveInstruction(i, 1); }} className="text-slate-400 hover:text-white">↓</button>
                          <button onClick={(e) => { e.stopPropagation(); removeInstruction(i); }} className="text-red-400 hover:text-red-300">×</button>
                        </div>
                      </div>

                      {(meta.needsSlot || meta.needsReg || meta.needsTarget || meta.needsCount) && (
                        <div className="mt-2 flex items-center gap-2 text-xs">
                          <span className="text-slate-400">
                            {meta.needsSlot ? "bloco" : meta.needsReg ? "reg" : meta.needsCount ? "x" : "linha"}
                          </span>
                          <input
                            type="number"
                            min={meta.needsSlot ? "0" : "1"}
                            max={
                              meta.needsSlot
                                ? level.floorSize - 1
                                : meta.needsReg
                                ? 1
                                : meta.needsCount
                                ? 9
                                : Math.max(1, activeList.length)
                            }
                            value={
                              meta.needsTarget
                                ? (inst.target ?? 0) + 1
                                : meta.needsCount
                                ? inst.count ?? 2
                                : inst.arg ?? 0
                            }
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              if (meta.needsTarget) updateInstruction(i, { target: Math.max(0, Math.min(activeList.length - 1, raw - 1)) });
                              else if (meta.needsCount) updateInstruction(i, { count: Math.max(1, Math.min(9, raw)) });
                              else if (meta.needsReg) updateInstruction(i, { arg: Math.max(0, Math.min(1, raw)) });
                              else updateInstruction(i, { arg: Math.max(0, Math.min(level.floorSize - 1, raw)) });
                            }}
                            className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
                          />
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-950 p-3 text-xs leading-relaxed text-slate-300">
                Passe o mouse sobre o símbolo para ver o comando completo.
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}
