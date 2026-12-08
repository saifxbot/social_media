'use client';

import { useMemo, useState } from 'react';
import { getCountryOptions } from '@/lib/location/countries';

const countryOptions = getCountryOptions('en');

type CountryOption = (typeof countryOptions)[number];

export default function CountryAutocomplete({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [input, setInput] = useState(countryOptions.find((option) => option.code === value)?.name ?? '');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const query = input.trim().toLocaleLowerCase('en');
  const matches = useMemo(
    () =>
      query ? countryOptions.filter((option) => option.name.toLocaleLowerCase('en').startsWith(query)).slice(0, 8) : [],
    [query],
  );

  const choose = (option: CountryOption) => {
    onChange(option.code);
    setInput(option.name);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div className="relative">
      <input
        aria-label="Country"
        aria-autocomplete="list"
        aria-controls="user-country-options"
        aria-expanded={open && Boolean(query)}
        aria-activedescendant={open && activeIndex >= 0 ? `user-country-${matches[activeIndex]?.code}` : undefined}
        role="combobox"
        autoComplete="off"
        placeholder="Search country name"
        value={input}
        onChange={(event) => {
          const next = event.target.value;
          const exact = countryOptions.find(
            (option) => option.name.toLocaleLowerCase('en') === next.trim().toLocaleLowerCase('en'),
          );
          setInput(next);
          onChange(exact?.code ?? '');
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setInput(countryOptions.find((option) => option.code === value)?.name ?? '');
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            return;
          }
          if (!matches.length) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.min(index + 1, matches.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter' && open) {
            event.preventDefault();
            choose(matches[activeIndex >= 0 ? activeIndex : 0]);
          }
        }}
        className="w-full rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm"
      />
      {open && query && (
        <div
          id="user-country-options"
          role="listbox"
          aria-label="Countries"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-gray-700 bg-[#171717] py-1 shadow-xl">
          {matches.length ? (
            matches.map((option, index) => (
              <button
                key={option.code}
                id={`user-country-${option.code}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                className="block w-full px-3 py-2 text-left text-sm text-gray-100 hover:bg-gray-700 focus:bg-gray-700">
                {option.name}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-sm text-gray-400">No matching countries</p>
          )}
        </div>
      )}
    </div>
  );
}
