import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import "./dropdown.css";

type Option<Value extends string> = { value: Value; label: string };

export default function Dropdown<Value extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: Value;
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  disabled?: boolean;
}) {
  return (
    <div className="kesar-dropdown">
      <Select.Root<Value>
        value={value}
        items={options}
        modal={false}
        disabled={disabled}
        onValueChange={(next) => {
          if (next !== null) onChange(next);
        }}
      >
        <Select.Label className="kesar-dropdown-label">{label}</Select.Label>
        <Select.Trigger className="kesar-dropdown-trigger">
          <Select.Value />
          <Select.Icon>
            <ChevronDown size={16} />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            className="kesar-dropdown-positioner"
            align="start"
            sideOffset={5}
            alignItemWithTrigger={false}
          >
            <Select.Popup className="kesar-dropdown-popup">
              <Select.List>
                {options.map((option) => (
                  <Select.Item
                    value={option.value}
                    key={option.value}
                    className="kesar-dropdown-item"
                  >
                    <Select.ItemText>{option.label}</Select.ItemText>
                    <Select.ItemIndicator>
                      <Check size={16} />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
