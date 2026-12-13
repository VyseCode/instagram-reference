export type SceneName =
  | "sunset-bay"
  | "neon-district"
  | "forest-mist"
  | "desert-dune"
  | "ocean-depth"
  | "city-lights"
  | "lavender-field"
  | "arctic-aurora"
  | "canyon-glow"
  | "rose-garden";

type Shape =
  | { kind: "circle"; cx: number; cy: number; r: number; fill: string; opacity?: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill: string; opacity?: number; rx?: number }
  | { kind: "path"; d: string; fill: string; opacity?: number };

export type SceneDef = { label: string; stops: string[]; shapes: Shape[] };

export const SCENE_GRADIENTS: Record<SceneName, SceneDef> = {
  "sunset-bay": {
    label: "Sunset Bay",
    stops: ["#ff9a56", "#ff6a88", "#845ec2"],
    shapes: [
      { kind: "circle", cx: 200, cy: 170, r: 55, fill: "#ffe29a", opacity: 0.95 },
      { kind: "path", d: "M0 300 Q100 260 200 300 T400 300 V400 H0 Z", fill: "#2b2d5c", opacity: 0.85 },
      { kind: "path", d: "M0 340 Q120 310 240 340 T400 340 V400 H0 Z", fill: "#1b1e3f", opacity: 0.9 },
    ],
  },
  "neon-district": {
    label: "Neon District",
    stops: ["#0f0c29", "#302b63", "#24243e"],
    shapes: [
      { kind: "rect", x: 40, y: 140, w: 60, h: 260, fill: "#ff2e88", opacity: 0.75, rx: 4 },
      { kind: "rect", x: 120, y: 90, w: 70, h: 310, fill: "#00e5ff", opacity: 0.7, rx: 4 },
      { kind: "rect", x: 220, y: 170, w: 55, h: 230, fill: "#ffe600", opacity: 0.7, rx: 4 },
      { kind: "rect", x: 300, y: 110, w: 65, h: 290, fill: "#7c4dff", opacity: 0.75, rx: 4 },
      { kind: "circle", cx: 90, cy: 60, r: 3, fill: "#ffffff", opacity: 0.9 },
      { kind: "circle", cx: 320, cy: 45, r: 3, fill: "#ffffff", opacity: 0.9 },
      { kind: "circle", cx: 200, cy: 70, r: 2.5, fill: "#ffffff", opacity: 0.8 },
    ],
  },
  "forest-mist": {
    label: "Forest Mist",
    stops: ["#134e5e", "#71b280"],
    shapes: [
      { kind: "path", d: "M0 400 L60 180 L120 400 Z", fill: "#0b3d2e", opacity: 0.9 },
      { kind: "path", d: "M90 400 L170 140 L250 400 Z", fill: "#14532d", opacity: 0.85 },
      { kind: "path", d: "M220 400 L300 170 L380 400 Z", fill: "#0b3d2e", opacity: 0.9 },
      { kind: "rect", x: 0, y: 250, w: 400, h: 60, fill: "#ffffff", opacity: 0.18 },
      { kind: "rect", x: 0, y: 320, w: 400, h: 50, fill: "#ffffff", opacity: 0.12 },
    ],
  },
  "desert-dune": {
    label: "Desert Dune",
    stops: ["#f6d365", "#fda085"],
    shapes: [
      { kind: "circle", cx: 300, cy: 90, r: 42, fill: "#fff3b0", opacity: 0.95 },
      { kind: "path", d: "M0 260 Q140 200 280 260 T400 250 V400 H0 Z", fill: "#d97706", opacity: 0.55 },
      { kind: "path", d: "M0 320 Q160 270 320 320 T400 315 V400 H0 Z", fill: "#92400e", opacity: 0.65 },
    ],
  },
  "ocean-depth": {
    label: "Ocean Depth",
    stops: ["#00c9ff", "#0072ff", "#001e4d"],
    shapes: [
      { kind: "circle", cx: 90, cy: 90, r: 26, fill: "#ffffff", opacity: 0.25 },
      { kind: "circle", cx: 300, cy: 150, r: 18, fill: "#ffffff", opacity: 0.2 },
      { kind: "circle", cx: 200, cy: 60, r: 12, fill: "#ffffff", opacity: 0.3 },
      { kind: "path", d: "M0 330 Q100 300 200 330 T400 330 V400 H0 Z", fill: "#001233", opacity: 0.7 },
    ],
  },
  "city-lights": {
    label: "City Lights",
    stops: ["#232526", "#414345"],
    shapes: [
      { kind: "rect", x: 30, y: 160, w: 70, h: 240, fill: "#111827", rx: 3 },
      { kind: "rect", x: 120, y: 100, w: 80, h: 300, fill: "#1f2937", rx: 3 },
      { kind: "rect", x: 220, y: 190, w: 60, h: 210, fill: "#111827", rx: 3 },
      { kind: "rect", x: 300, y: 130, w: 75, h: 270, fill: "#1f2937", rx: 3 },
      { kind: "rect", x: 45, y: 185, w: 12, h: 12, fill: "#fbbf24" },
      { kind: "rect", x: 70, y: 220, w: 12, h: 12, fill: "#fde68a" },
      { kind: "rect", x: 140, y: 140, w: 12, h: 12, fill: "#fbbf24" },
      { kind: "rect", x: 165, y: 200, w: 12, h: 12, fill: "#fde68a" },
      { kind: "rect", x: 320, y: 170, w: 12, h: 12, fill: "#fbbf24" },
      { kind: "rect", x: 345, y: 240, w: 12, h: 12, fill: "#fde68a" },
    ],
  },
  "lavender-field": {
    label: "Lavender Field",
    stops: ["#a18cd1", "#fbc2eb"],
    shapes: [
      { kind: "circle", cx: 310, cy: 80, r: 36, fill: "#fff7ed", opacity: 0.9 },
      { kind: "path", d: "M0 280 Q200 240 400 280 V400 H0 Z", fill: "#7c3aed", opacity: 0.55 },
      { kind: "path", d: "M0 330 Q200 300 400 330 V400 H0 Z", fill: "#5b21b6", opacity: 0.7 },
    ],
  },
  "arctic-aurora": {
    label: "Arctic Aurora",
    stops: ["#0f2027", "#203a43", "#2c5364"],
    shapes: [
      { kind: "path", d: "M0 120 Q120 60 240 120 T400 110 V190 Q280 240 160 190 T0 200 Z", fill: "#34d399", opacity: 0.5 },
      { kind: "path", d: "M0 170 Q140 120 260 170 T400 160 V220 Q260 260 140 220 T0 230 Z", fill: "#a78bfa", opacity: 0.4 },
      { kind: "path", d: "M0 330 L80 260 L160 330 L240 250 L320 330 L400 270 V400 H0 Z", fill: "#e5e7eb", opacity: 0.9 },
      { kind: "circle", cx: 60, cy: 50, r: 2.5, fill: "#ffffff" },
      { kind: "circle", cx: 180, cy: 35, r: 2, fill: "#ffffff" },
      { kind: "circle", cx: 330, cy: 60, r: 2.5, fill: "#ffffff" },
    ],
  },
  "canyon-glow": {
    label: "Canyon Glow",
    stops: ["#cb2d3e", "#ef473a"],
    shapes: [
      { kind: "path", d: "M0 180 L140 180 L110 400 H0 Z", fill: "#7f1d1d", opacity: 0.8 },
      { kind: "path", d: "M400 160 L260 160 L290 400 H400 Z", fill: "#991b1b", opacity: 0.8 },
      { kind: "path", d: "M0 400 L120 260 L280 260 L400 400 Z", fill: "#450a0a", opacity: 0.85 },
      { kind: "circle", cx: 200, cy: 120, r: 34, fill: "#fde68a", opacity: 0.9 },
    ],
  },
  "rose-garden": {
    label: "Rose Garden",
    stops: ["#ffafbd", "#ffc3a0"],
    shapes: [
      { kind: "circle", cx: 90, cy: 120, r: 30, fill: "#e11d48", opacity: 0.75 },
      { kind: "circle", cx: 200, cy: 90, r: 24, fill: "#fb7185", opacity: 0.8 },
      { kind: "circle", cx: 310, cy: 140, r: 34, fill: "#e11d48", opacity: 0.7 },
      { kind: "circle", cx: 150, cy: 220, r: 26, fill: "#f43f5e", opacity: 0.75 },
      { kind: "circle", cx: 270, cy: 240, r: 28, fill: "#fb7185", opacity: 0.8 },
      { kind: "path", d: "M0 330 Q200 300 400 330 V400 H0 Z", fill: "#166534", opacity: 0.8 },
    ],
  },
};
