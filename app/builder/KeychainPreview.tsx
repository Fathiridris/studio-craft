// Pratinjau keychain sesuai desain: ring di atas, tali menggantung,
// anyaman di dekat ring, dan satu charm di samping.
const ASSETS = "/images/materials/keychain";

// Ukuran dalam satuan viewBox 400x400.
const RING = 46;
const CORD = { length: 290, width: 290 * (75 / 1017) };
const BRAID = { start: 16, length: 78, width: 32 };
const CHARM = 66;

export default function KeychainPreview({
  cord,
  braid,
  charm,
}: {
  cord?: string | null;
  braid?: string | null;
  charm?: string | null;
}) {
  return (
    <svg
      viewBox="0 0 400 400"
      className="aspect-square h-auto w-full max-w-[400px] select-none"
      role="img"
      aria-label="Pratinjau keychain"
    >
      {/* Gambar tali dan anyaman mendatar, diputar agar menggantung. */}
      <g transform="translate(200 62) rotate(90)">
        {cord ? (
          <image
            href={cord}
            x={0}
            y={-CORD.width / 2}
            width={CORD.length}
            height={CORD.width}
            preserveAspectRatio="none"
          />
        ) : (
          <line
            x1={0}
            x2={CORD.length}
            stroke="#9b9488"
            strokeWidth="4"
            strokeDasharray="8 6"
          />
        )}

        {braid && (
          <image
            href={braid}
            x={BRAID.start}
            y={-BRAID.width / 2}
            width={BRAID.length}
            height={BRAID.width}
            preserveAspectRatio="none"
          />
        )}
      </g>

      <image
        href={`${ASSETS}/ring.png`}
        x={200 - RING / 2}
        y={68 - RING}
        width={RING}
        height={RING}
      />

      {charm && (
        <image
          href={charm}
          x={206}
          y={58}
          width={CHARM}
          height={CHARM}
          preserveAspectRatio="xMidYMin meet"
        />
      )}
    </svg>
  );
}
