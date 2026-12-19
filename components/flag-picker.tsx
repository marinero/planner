"use client";

export function FlagChoice({
  value,
  yes,
  no,
  canEdit,
  onChange,
}: {
  value: boolean | null;
  yes: string;
  no: string;
  canEdit: boolean;
  onChange: (value: boolean) => void;
}) {
  if (!canEdit) return <span>{value == null ? "—" : value ? yes : no}</span>;
  return (
    <span className="inline-flex overflow-hidden rounded-md border border-stone-300 text-xs">
      <button type="button" onClick={() => onChange(true)} className={`px-2 py-1 ${value === true ? "bg-stone-900 text-white" : "bg-white text-stone-700"}`}>
        {yes}
      </button>
      <button type="button" onClick={() => onChange(false)} className={`border-l border-stone-300 px-2 py-1 ${value === false ? "bg-stone-900 text-white" : "bg-white text-stone-700"}`}>
        {no}
      </button>
    </span>
  );
}

export function FlagSelect({
  value,
  yes,
  no,
  canEdit,
  onChange,
}: {
  value: boolean | null;
  yes: string;
  no: string;
  canEdit: boolean;
  onChange: (value: boolean) => void;
}) {
  if (!canEdit) return <span className="truncate">{value == null ? "" : value ? yes : no}</span>;
  return (
    <select
      aria-label={yes}
      value={value == null ? "" : value ? "yes" : "no"}
      onChange={(event) => onChange(event.target.value === "yes")}
      className="max-w-full rounded border border-stone-200 bg-white px-1 py-0 text-xs"
    >
      <option value="" disabled>
        —
      </option>
      <option value="yes">{yes}</option>
      <option value="no">{no}</option>
    </select>
  );
}
