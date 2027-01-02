// The little clay characters, one for each AI company.
//
// Each one is a few pictures on top of each other (body, left arm, right arm), so
// plain CSS can swing the arms. The moves are in globals.css under "Blobs".
// The pictures were made in Blender and live in public/blobs/.
import Image from "next/image";
import { cn } from "@/lib/utils";

// Where each arm joins the body: [left x, left y, right x, right y], in % of the picture.
const SHOULDERS = {
  gemini: [26.7, 57.5, 73, 58],
  gpt: [28.8, 68.7, 70.9, 69.2],
  claude: [20.5, 61.2, 79.4, 61.8],
  groq: [27.2, 65, 72.5, 65.5],
  other: [27.8, 65, 72, 65.5],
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
  const layer = (part, cls) => <Image src={`/blobs/${who}-${part}.webp`} alt="" width={360} height={360} unoptimized loading="eager" className={cls} />;
  return (
    <span
      aria-hidden="true"
      className={cn("tw-blob", wave && "is-waving", failed && "is-failed", className)}
      style={{ "--size": size, "--delay": `${delay}s`, "--left": `${lx}% ${ly}%`, "--right": `${rx}% ${ry}%` }}
    >
      <span className="tw-blob-body">
        {layer("ok", "tw-blob-awake")}
        {failed && layer("off", "tw-blob-asleep")}
        {layer("left", "tw-blob-left")}
        {layer("right", "tw-blob-right")}
      </span>
    </span>
  );
}
