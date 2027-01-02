// The little white characters, one for each AI company. Only the outline is different.
//
// Each one is a few pictures on top of each other (two arms, then the body), so
// plain CSS can swing the arms. The moves are in globals.css under "Blobs".
// The pictures were made in Blender and live in public/blobs/. To change them, see art/blobs.py.
import Image from "next/image";
import { cn } from "@/lib/utils";

// Where each arm joins the body: [left x, left y, right x, right y], in % of the picture.
const SHOULDERS = {
  gemini: [30.5, 50.5, 70.5, 50.7],
  gpt: [32.2, 52.8, 68.8, 53.0],
  claude: [25.6, 50.5, 75.5, 50.8],
  groq: [31.1, 51.6, 69.9, 51.8],
  other: [32.2, 48.3, 68.8, 48.5],
};

// Which character belongs to a model. Groq hosts other companies' models, so it's checked first.
export function blobFor(model = "", provider = "") {
  const name = `${provider}/${model}`.toLowerCase();
  if (name.includes("groq")) return "groq";
  if (/gemini|gemma|google/.test(name)) return "gemini";
  if (/claude|anthropic/.test(name)) return "claude";
  if (/gpt|openai|\/o\d/.test(name)) return "gpt";
  return "other";
}

// size: any CSS width. wave: says hello once, then keeps swinging its arms.
// failed: stands for a moment, then falls over and closes its eyes.
// Always decoration: the words beside it say the same thing.
export default function Blob({ who = "other", size = "7rem", wave = false, failed = false, delay = 0, className }) {
  const [lx, ly, rx, ry] = SHOULDERS[who];
  const layer = (part, cls) => <Image src={`/blobs/${who}-${part}.webp`} alt="" width={400} height={400} unoptimized loading="eager" className={cls} />;
  return (
    <span
      aria-hidden="true"
      className={cn("tw-blob", wave && "is-waving", failed && "is-failed", className)}
      style={{ "--size": size, "--delay": `${delay}s`, "--left": `${lx}% ${ly}%`, "--right": `${rx}% ${ry}%` }}
    >
      <span className="tw-blob-body">
        {layer("left", "tw-blob-left")}
        {layer("right", "tw-blob-right")}
        {layer("ok", "tw-blob-awake")}
        {failed && layer("off", "tw-blob-asleep")}
      </span>
    </span>
  );
}
