// How each trace status looks everywhere in the app.
import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const STATUS = {
  success: { label: "Success", variant: "success", Icon: CircleCheck },
  fallback: { label: "Fallback", variant: "warning", Icon: TriangleAlert },
  error: { label: "Error", variant: "destructive", Icon: CircleX },
};

export function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.success;
  return (
    <Badge variant={s.variant}>
      <s.Icon aria-hidden="true" />
      {s.label}
    </Badge>
  );
}
