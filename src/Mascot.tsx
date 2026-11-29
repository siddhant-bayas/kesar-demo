import sprites from "./assets/kesar-stickers.webp";

export default function Mascot({
  n = 0,
  size = 42,
}: {
  n?: number;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="k-mascot"
      style={{
        width: size,
        height: size,
        backgroundImage: "url(" + sprites + ")",
        backgroundPosition:
          ((n % 4) * 100) / 3 + "% " + Math.floor(n / 4) * 100 + "%",
      }}
    />
  );
}
