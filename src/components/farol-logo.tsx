/** Símbolo do Farol PIER7. Usa a cor do texto (currentColor): branco no tema escuro, preto no claro. */
export function FarolLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 627 627" className={className} role="img" aria-label="Farol PIER7">
      <path transform="translate(1.5 -5.5)" fill="currentColor" fillRule="evenodd" d="M 312,92 A 223,227 0 1 1 312,546 A 223,227 0 1 1 312,92 Z M 312,189 L 239.5,262 L 384.5,262 Z M 286,280 L 338,280 L 338,326 L 286,326 Z M 105.5,235 L 271.5,293 L 271.5,306 L 102.5,367 A 216,220 0 0 1 105.5,235 Z M 518.5,235 L 352.5,293 L 352.5,306 L 521.5,367 A 216,220 0 0 0 518.5,235 Z M 108,388 L 273,332 L 215,509 A 216,220 0 0 1 108,388 Z M 516,388 L 351,332 L 409,509 A 216,220 0 0 0 516,388 Z" />
    </svg>
  );
}
