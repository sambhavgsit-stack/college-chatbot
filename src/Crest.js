// The product mark: a shield holding an open book.
export default function Crest({ size = 28 }) {
  return (
    <svg className="crest" width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 3 42 9v14c0 11-8 18.5-18 22C14 41.500 6 34 6 23V9l18-6Z" stroke="currentColor" strokeWidth="2" />
      <path d="M13 17c4-1.5 8-1 11 1.500 3-2.500 7-3 11-1.500v14c-4-1.500 -8-1-11 1.500-3-2.500-7-3-11-1.500V17ZM24 18.500v14" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
