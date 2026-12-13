import { SCENE_GRADIENTS, type SceneName } from "@/lib/scenes";

export const FILTERS = [
  { name: "original", label: "Original" },
  { name: "vivid", label: "Vivid" },
  { name: "mono", label: "Mono" },
  { name: "warm", label: "Warm" },
  { name: "cool", label: "Cool" },
  { name: "fade", label: "Fade" },
  { name: "noir", label: "Noir" },
  { name: "golden", label: "Golden" },
] as const;

export const SCENE_LIST = Object.keys(SCENE_GRADIENTS) as SceneName[];

/** Simulated media: deterministic gradient + decorative SVG shapes per scene. */
export function SceneArt({ scene, className = "" }: { scene: string; className?: string }) {
  const def = SCENE_GRADIENTS[scene as SceneName] ?? SCENE_GRADIENTS["sunset-bay"];
  return (
    <svg viewBox="0 0 400 400" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`g-${scene}`} x1="0" y1="0" x2="1" y2="1">
          {def.stops.map((s, i) => (
            <stop key={i} offset={`${(i / (def.stops.length - 1)) * 100}%`} stopColor={s} />
          ))}
        </linearGradient>
      </defs>
      <rect width="400" height="400" fill={`url(#g-${scene})`} />
      {def.shapes.map((shape, i) => {
        if (shape.kind === "circle") {
          return <circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} fill={shape.fill} opacity={shape.opacity ?? 0.8} />;
        }
        if (shape.kind === "rect") {
          return <rect key={i} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={shape.fill} opacity={shape.opacity ?? 0.8} rx={shape.rx ?? 0} />;
        }
        return <path key={i} d={shape.d} fill={shape.fill} opacity={shape.opacity ?? 0.8} />;
      })}
    </svg>
  );
}

export function FilteredScene({
  scene,
  filter,
  className = "",
  label,
}: {
  scene: string;
  filter: string;
  className?: string;
  label?: string;
}) {
  return (
    <div className={`filter-${filter} ${className}`} role="img" aria-label={label ?? `${scene} scene`}>
      <SceneArt scene={scene} className="h-full w-full" />
    </div>
  );
}
