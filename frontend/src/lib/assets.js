// Properties grouped by colour (in board order), then railroads, then utilities.
const colorOrder = (asset) => (asset.type === 'property' ? asset.color : asset.type === 'plane' ? 100 : 101);
export const byColor = (a, b) => colorOrder(a) - colorOrder(b) || a.id - b.id;
