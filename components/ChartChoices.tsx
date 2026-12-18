"use client";

type Props = {
  label: string;
  options: readonly (readonly [string, string])[];
  value: string;
  onChange: (value: string) => void;
  controls?: string;
};

export default function ChartChoices({ label, options, value, onChange, controls }: Props) {
  return (
    <div className="chart-choices" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {options.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={value === id}
            aria-controls={controls} onClick={() => onChange(id)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
