
"use client";

import { useState } from "react";

type Category = {
  id: string;
  name: string;
};

export default function CategoryToggle({
  categories,
}: {
  categories: Category[];
}) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggleCategory(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {categories.map((category) => {
        const active = selected.includes(category.id);

        return (
          <label
            key={category.id}
            className={`cursor-pointer rounded-lg border px-4 py-2.5 text-sm font-medium transition ${
              active
                ? "border-[#987653] bg-[#987653] text-white"
                : "border-[#dedbd3] bg-white text-[#716c63] hover:border-[#987653]"
            }`}
          >
            <input
              type="checkbox"
              name="categoryIds"
              value={category.id}
              checked={active}
              onChange={() => toggleCategory(category.id)}
              className="sr-only"
            />
            {category.name}
          </label>
        );
      })}
    </div>
  );
}
