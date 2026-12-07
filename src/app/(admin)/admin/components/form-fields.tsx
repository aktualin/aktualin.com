"use client";

import { useId, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface SelectOption {
  value: string;
  label: string;
}

const NONE = "__none__";

// Radix Select cannot hold an empty-string item, so an optional field keeps its
// submitted value in a hidden input and uses a sentinel for the "clear" row.
// Required selects pass the value straight through.
export function SelectField({
  name,
  options,
  defaultValue = "",
  placeholder = "Pilih…",
  emptyLabel,
  required,
}: {
  name: string;
  options: SelectOption[];
  defaultValue?: string;
  placeholder?: string;
  emptyLabel?: string;
  required?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);

  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select
        value={value || undefined}
        onValueChange={(next) => setValue(next === NONE ? "" : next)}
        required={required}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {emptyLabel && <SelectItem value={NONE}>{emptyLabel}</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}

export function CheckboxField({
  name,
  label,
  description,
  value = "on",
  defaultChecked,
}: {
  name: string;
  label: string;
  description?: string;
  value?: string;
  defaultChecked?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <Checkbox id={id} name={name} value={value} defaultChecked={defaultChecked} className="mt-0.5" />
      <div className="grid gap-0.5 leading-none">
        <Label htmlFor={id} className="font-medium text-ink-soft">
          {label}
        </Label>
        {description && <span className="text-xs text-ink-muted">{description}</span>}
      </div>
    </div>
  );
}
