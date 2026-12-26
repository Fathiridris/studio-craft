
"use client";

import { useState } from "react";

function hexToHsl(hex: string) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation =
      light > 0.5
        ? delta / (2 - max - min)
        : delta / (max + min);

    switch (max) {
      case r:
        hue = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        hue = (b - r) / delta + 2;
        break;
      default:
        hue = (r - g) / delta + 4;
    }

    hue *= 60;
  }

  return {
    h: Math.round(hue),
    s: Math.round(saturation * 100),
    l: Math.round(light * 100),
  };
}

function hslToHex(h: number, s: number, l: number) {
  const saturation = s / 100;
  const lightness = l / 100;
  const a = saturation * Math.min(lightness, 1 - lightness);

  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const color =
      lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));

    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };

  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase();
}

export default function ColorPickerField({
  name = "colorHex",
  defaultValue = "",
}: {
  name?: string;
  defaultValue?: string;
}) {
  const initial = /^#[0-9a-fA-F]{6}$/.test(defaultValue)
    ? hexToHsl(defaultValue)
    : { h: 35, s: 50, l: 80 };

  const [hue, setHue] = useState(initial.h);
  const [saturation, setSaturation] = useState(initial.s);
  const [lightness, setLightness] = useState(initial.l);
  const [selected, setSelected] = useState(Boolean(defaultValue));

  const hex = hslToHex(hue, saturation, lightness);

  const sliderClass = "w-full cursor-pointer accent-[#987653]";

  return (
    <div className="space-y-4 rounded-lg border border-[#dedbd3] bg-white p-4">
      <input
        type="hidden"
        name={name}
        value={selected ? hex : ""}
      />

      <div className="flex items-center gap-3">
        <div
          className="h-12 w-12 rounded-lg border border-[#dedbd3]"
          style={{
            backgroundColor: selected ? hex : "#f4f1eb",
          }}
        />

        <div className="min-w-0 flex-1">
          <p className="text-xs text-[#716c63]">Preview warna</p>
          <p className="text-sm font-semibold text-[#302d28]">
            {selected ? hex : "Belum dipilih"}
          </p>
        </div>

        {selected && (
          <button
            type="button"
            onClick={() => setSelected(false)}
            className="text-xs text-[#987653] underline"
          >
            Hapus
          </button>
        )}
      </div>

      <label className="block space-y-2 text-sm text-[#302d28]">
        <span className="flex justify-between">
          Hue
          <span className="text-[#716c63]">{hue}°</span>
        </span>
        <input
          type="range"
          min="0"
          max="360"
          value={hue}
          onChange={(e) => {
            setHue(Number(e.target.value));
            setSelected(true);
          }}
          className={sliderClass}
        />
      </label>

      <label className="block space-y-2 text-sm text-[#302d28]">
        <span className="flex justify-between">
          Saturation
          <span className="text-[#716c63]">{saturation}%</span>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          value={saturation}
          onChange={(e) => {
            setSaturation(Number(e.target.value));
            setSelected(true);
          }}
          className={sliderClass}
        />
      </label>

      <label className="block space-y-2 text-sm text-[#302d28]">
        <span className="flex justify-between">
          Lightness
          <span className="text-[#716c63]">{lightness}%</span>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          value={lightness}
          onChange={(e) => {
            setLightness(Number(e.target.value));
            setSelected(true);
          }}
          className={sliderClass}
        />
      </label>
    </div>
  );
}
