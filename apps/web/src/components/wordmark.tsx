export function Wordmark({ size }: { size?: 'sm' | 'sidebar' }) {
  return (
    <div
      className={`font-display font-extrabold leading-none tracking-[-0.056em] ${size === 'sm' ? 'text-2xl' : size === 'sidebar' ? 'text-[28px]' : 'text-3xl'}`}
      aria-label="Nexo"
    >
      ne<span className="text-nexo-accent">x</span>o<span className="text-nexo-accent">.</span>
    </div>
  )
}
