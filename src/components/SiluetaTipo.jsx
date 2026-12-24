// Siluetas de perfil para elegir por tipo de carrocería. `vidrio` es el color de las ventanillas.
const BAJO = 'Q115 37 112 37L102 37A10 10 0 0 0 82 37L38 37A10 10 0 0 0 18 37L9 37Q6 37 6 34Z'
const CARROCERIAS = {
  Sedán: ['M6 34L6 26Q7 21 14 20L30 18Q40 8 52 7L68 7Q78 8 88 18L106 21Q114 23 115 29L115 34' + BAJO, 'M37 18Q44 11 53 10.5L58 10.5L58 18ZM62 10.5L68 10.5Q75 11 83 18L62 18Z'],
  Hatchback: ['M6 34L7 22Q8 18 13 15Q20 8 32 7L62 7Q72 8 82 18L104 21Q114 23 115 29L115 34' + BAJO, 'M19 17.5Q24 10.5 33 10.5L46 10.5L46 17.5ZM50 10.5L61 10.5Q68 11 76 17.5L50 17.5Z'],
  SUV: ['M6 34L6 17Q7 7 17 5L64 4Q72 4 82 16L104 18Q114 20 115 27L115 34' + BAJO, 'M13 16Q15 9 21 8.5L42 8L42 16ZM46 8L63 8Q69 8 76 16L46 16Z'],
  Pickup: ['M6 34L5 20L46 20L50 8Q51 5 55 5L70 5Q76 5 84 17L106 20Q114 22 115 28L115 34' + BAJO, 'M54 17L57 9L64 9L64 17ZM68 9L71 9Q74 10 79 17L68 17Z'],
  Minivan: ['M6 34L6 14Q7 5 18 4L70 4Q82 5 96 18L108 21Q115 23 115 29L115 34' + BAJO, 'M12 16L14 9Q15 8 18 8L32 8L32 16ZM36 8L56 8L56 16ZM60 8L69 8Q77 9 86 16L60 16Z'],
  Coupé: ['M6 34L6 26Q8 22 16 21Q32 11 48 10L60 10Q72 11 86 20L107 23Q115 25 115 30L115 34' + BAJO, 'M31 20Q40 13.5 50 13L56 13L56 20ZM60 13Q70 14 79 20L60 20Z'],
}

export default function SiluetaTipo({ tipo, vidrio = '#fff' }) {
  const auto = CARROCERIAS[tipo]
  return (
    <svg className="silueta" viewBox="0 0 120 48" fill="currentColor" aria-hidden="true">
      {auto && <><path d={auto[0]} /><path d={auto[1]} fill={vidrio} /><circle cx="28" cy="37" r="8" /><circle cx="28" cy="37" r="3.4" fill={vidrio} /><circle cx="92" cy="37" r="8" /><circle cx="92" cy="37" r="3.4" fill={vidrio} /></>}
      {tipo === 'motos' && <>
        <path d="M22 19Q34 17 48 21L57 13Q66 10 77 14L79 20L70 26L66 36L46 36L42 27L25 24Z" />
        <path d="M30 34L52 31M90 34L76 9L69 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="30" cy="34" r="9.5" fill="none" stroke="currentColor" strokeWidth="4.5" /><circle cx="90" cy="34" r="9.5" fill="none" stroke="currentColor" strokeWidth="4.5" />
      </>}
      {tipo === 'nautica' && <><path d="M8 26L113 22Q105 38 92 41L24 41Q12 38 8 26Z" /><path d="M38 23.5L47 11L74 11L86 21.5Z" /><path d="M46 20.5L50.5 14.5L59 14.5L59 20ZM63 14.5L72 14.5L78 19.3L63 19.8Z" fill={vidrio} /></>}
    </svg>
  )
}
