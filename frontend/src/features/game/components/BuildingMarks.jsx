// Houses (green squares) or a hotel (red bar). level: 1-4 houses, 5 hotel.
export function BuildingMarks({ level }) {
  if (!level) return null;
  if (level >= 5) return <span className="building-marks" title="Отель"><b className="hotel-mark" /></span>;
  return (
    <span className="building-marks" title={`Домов: ${level}`}>
      {Array.from({ length: level }, (_, index) => <b className="house-mark" key={index} />)}
    </span>
  );
}
