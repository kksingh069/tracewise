import { cn } from "@/lib/utils";

// shadcn/ui Table family.
function Table({ className, ...props }) {
  return (
    <div data-slot="table-container" className="tw-edge tw-edge-inside relative w-full overflow-x-auto rounded-2xl border border-line">
      <table data-slot="table" className={cn("w-full caption-bottom text-left text-sm", className)} {...props} />
    </div>
  );
}
const TableHeader = ({ className, ...p }) => <thead data-slot="table-header" className={cn("text-xs text-muted", className)} {...p} />;
const TableBody = ({ className, ...p }) => <tbody data-slot="table-body" className={className} {...p} />;
const TableRow = ({ className, ...p }) => (
  <tr data-slot="table-row" className={cn("border-t border-line transition-colors first:border-t-0 hover:bg-card-2/60", className)} {...p} />
);
const TableHead = ({ className, ...p }) => <th data-slot="table-head" scope="col" className={cn("h-11 px-4 font-medium whitespace-nowrap", className)} {...p} />;
const TableCell = ({ className, ...p }) => <td data-slot="table-cell" className={cn("px-4 py-3 whitespace-nowrap", className)} {...p} />;

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell };
