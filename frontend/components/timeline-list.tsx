import { timeline } from "@/lib/mock-data";
import clsx from "clsx";

const statusClass = {
  success: "text-emerald-300 bg-emerald-400/15",
  running: "text-blue-200 bg-blue-400/15",
  pending: "text-slate-300 bg-slate-400/15",
};

export function TimelineList() {
  return (
    <div className="space-y-3">
      {timeline.map((item, index) => (
        <div
          key={item.step}
          className="flex items-start justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-3"
        >
          <div>
            <p className="text-sm font-medium text-white">
              {index + 1}. {item.step}
            </p>
            <p className="mt-1 text-xs text-slate-400">{item.detail}</p>
          </div>
          <span className={clsx("rounded-full px-2 py-1 text-xs", statusClass[item.status])}>
            {item.status}
          </span>
        </div>
      ))}
    </div>
  );
}
