module.exports = {
  plugins: ['prettier-plugin-tailwindcss'],
  tailwindFunctions: ['clsx', 'cva', 'twMerge'],
  tailwindAttributes: ['class', 'className', 'iconClassName'],
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 120,
  bracketSameLine: true,
  tabWidth: 2, // explicitly enforce 2 spaces
  endOfLine: 'lf',
};
