"use client";

import { useState } from "react";

type Props = { title: string; days: string[]; values: number[] };

const W = 560;
const H = 160;
const PAD_B = 22;
const PAD_T = 18;

function dayLabel(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** One series per day as thin bars with a hover tooltip and a table view (A10). Single series: the title names it. */
export function ActivityChart({ title, days, values }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...values);
  const slot = W / values.length;
  const bar = Math.min(18, slot - 6);
  const plot = H - PAD_B - PAD_T;
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <figure className="space-y-2">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">
          {total} in {values.length} days ·{" "}
          <button type="button" className="font-semibold text-accent hover:text-accent-hover" onClick={() => setTable((t) => !t)}>
            {table ? "Chart" : "Table"}
          </button>
        </span>
      </figcaption>
      {table ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 font-semibold">Day</th>
              <th className="py-1 text-right font-semibold">{title}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d, i) => (
              <tr key={d} className="border-t border-border">
                <td className="py-1">{dayLabel(d)}</td>
                <td className="py-1 text-right tabular-nums">{values[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title}, last ${values.length} days, ${total} in total`}>
            <line x1={0} x2={W} y1={H - PAD_B} y2={H - PAD_B} className="stroke-border" strokeWidth={1} />
            <text x={0} y={10} className="fill-muted text-[11px]">
              {max}
            </text>
            <line x1={0} x2={W} y1={PAD_T} y2={PAD_T} className="stroke-border" strokeWidth={1} strokeDasharray="2 4" />
            {values.map((v, i) => {
              const h = v === 0 ? 0 : Math.max(3, (v / max) * plot);
              const x = i * slot + (slot - bar) / 2;
              return (
                <g key={days[i]} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
                  {h > 0 ? (
                    <rect
                      x={x}
                      y={H - PAD_B - h}
                      width={bar}
                      height={h}
                      rx={4}
                      className={hover === i ? "fill-accent-hover" : "fill-accent"}
                    />
                  ) : null}
                  {i === 0 || i === values.length - 1 || i === Math.floor(values.length / 2) ? (
                    <text x={i * slot + slot / 2} y={H - 6} textAnchor="middle" className="fill-muted text-[11px]">
                      {i === values.length - 1 ? "Today" : dayLabel(days[i] ?? "")}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
          {hover !== null ? (
            <div
              className="pointer-events-none absolute top-0 rounded-md border border-border bg-surface px-2 py-1 text-xs shadow-sm"
              style={{ left: `${Math.min(80, ((hover + 0.5) / values.length) * 100)}%` }}
            >
              <span className="text-muted">{dayLabel(days[hover] ?? "")}</span>{" "}
              <span className="font-semibold tabular-nums">{values[hover]}</span>
            </div>
          ) : null}
        </div>
      )}
    </figure>
  );
}
