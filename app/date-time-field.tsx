"use client";

import { CalendarDays, Clock3 } from "lucide-react";
import { useId, useState } from "react";

export function DateTimeField({ label, name, type, initialValue = "", required = false }: {
  label: string;
  name: string;
  type: "date" | "time";
  initialValue?: string;
  required?: boolean;
}) {
  const id = useId();
  const [value, setValue] = useState(initialValue);
  const Icon = type === "date" ? CalendarDays : Clock3;
  const display = !value ? (type === "date" ? "날짜 선택" : "시간 선택")
    : type === "time" ? value.slice(0, 5) : value.split("-").map(Number).join(". ") + ".";

  return (
    <div className="date-time-field">
      <label htmlFor={id}>{label}</label>
      <div className="date-time-row">
        <div className="date-time-control">
          <div className={!value ? "date-time-placeholder" : undefined} aria-hidden="true">
            <Icon size={17} />
            <span>{display}</span>
          </div>
          <input id={id} type={type} name={name} value={value} required={required}
            onChange={(event) => setValue(event.target.value)} />
        </div>
        {type === "time" && value && !required && (
          <button type="button" className="text-action" onClick={() => {
            setValue("");
            document.getElementById(id)?.focus({ preventScroll: true });
          }}>시간 지우기</button>
        )}
      </div>
    </div>
  );
}
