/* Corrected budget release figures from the Financial Performance report, in millions of pesos. */
window.OMEFinanceFigures = {
  years: [2020, 2021, 2022, 2023, 2024, 2025, 2026],
  release: {
    approp: [364.884, 458.100, 510.683, 601.646, 2680.920, 1624.460, 964.285],
    allot: [337.966, 440.300, 481.841, 577.199, 2604.790, 602.863, 894.381]
  }
};
// Lays fiscal years saved in Manage Data over the built-in figures above (used by the homepage).
window.OMEFinanceFigures.withSaved = function (saved) {
  const base = window.OMEFinanceFigures;
  const rows = new Map(base.years.map((year, i) => [year, [base.release.approp[i], base.release.allot[i]]]));
  Object.entries(saved || {}).forEach(([year, content]) => {
    const amount = key => content.totals?.[key] ?? ['PS', 'MOOE', 'CO'].reduce((n, cls) => n + (Number(content.execution?.[cls]?.[key]) || 0), 0);
    rows.set(Number(year), [amount('approp') / 1e6, amount('allot') / 1e6]);
  });
  const years = [...rows.keys()].sort((a, b) => a - b);
  return { years, release: { approp: years.map(y => rows.get(y)[0]), allot: years.map(y => rows.get(y)[1]) } };
};
