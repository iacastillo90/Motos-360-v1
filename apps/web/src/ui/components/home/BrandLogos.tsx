import React, { useId } from 'react';

export interface BrandLogoProps {
  className?: string;
}

/** Logo K&N (K y N geométricos con esquinas vivas + & trazado). */
export const LogoKN: React.FC<BrandLogoProps> = ({ className = 'h-11 w-auto' }) => (
  <svg
    viewBox="4 6 130 68"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    {/* K */}
    <path
      fill="currentColor"
      d="M21 8.8H43L37.5 22.8L54 8.8H73.5L51.8 25.2L65 39.2H45L36.2 26.8L30.2 39.2H7.8L21 8.8Z"
    />
    {/* N */}
    <path
      fill="currentColor"
      d="M28.6 41.8H65L72.6 60.4L83.6 41.8H103.4L90.2 70H56.2L48.4 51L37.4 70H17.6L28.6 41.8Z"
    />
    {/* & */}
    <path
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M85.1 8.7Q87.9 7.9 89.8 7.9Q91.7 7.8 93.5 8.5Q95.2 9.2 96.4 9.2Q97.6 9.2 99.3 10.8Q101.0 12.4 101.3 13.7Q101.6 15.0 101.3 16.8Q101.0 18.7 100.3 19.2Q99.5 19.7 97.0 19.7Q94.5 19.7 94.2 21.1Q93.9 22.4 94.4 23.0Q94.9 23.5 100.4 23.8Q105.8 24.1 110.8 26.7Q115.8 29.3 117.6 29.7Q119.5 30.1 121.1 29.1Q122.7 28.1 122.9 26.7Q123.1 25.3 121.8 23.9Q120.5 22.5 118.7 22.0Q116.8 21.5 116.7 20.9Q116.5 20.3 117.8 19.9Q119.2 19.4 121.9 19.7Q124.6 20.0 127.1 22.2Q129.6 24.4 130.5 26.0Q131.3 27.5 131.3 30.8Q131.3 34.1 130.2 36.3Q129.1 38.6 127.6 39.6Q126.1 40.6 122.4 40.6Q118.6 40.6 116.9 39.9Q115.2 39.2 109.9 33.7Q104.7 28.2 104.1 28.5Q103.6 28.9 103.3 30.4Q103.0 31.9 102.0 33.5Q101.0 35.0 99.6 36.1Q98.2 37.2 96.8 37.4Q95.4 37.6 94.0 38.4Q92.6 39.2 85.8 39.3Q79.0 39.5 75.2 38.1Q71.4 36.7 70.3 35.5Q69.2 34.3 69.2 30.4Q69.2 26.4 71.4 24.3Q73.7 22.2 76.9 21.7Q80.1 21.3 80.2 20.8Q80.4 20.3 78.8 18.7Q77.1 17.0 77.4 15.4Q77.7 13.7 78.7 12.5Q79.7 11.2 81.0 10.4Q82.2 9.5 85.1 8.7Z M86.7 24.3Q88.5 23.6 89.6 23.6Q90.7 23.5 91.2 23.9Q91.7 24.3 91.5 25.0Q91.4 25.6 89.9 27.2Q88.4 28.9 88.7 30.4Q89.0 32.0 89.6 32.4Q90.2 32.9 91.8 32.6Q93.4 32.3 93.8 32.7Q94.2 33.1 93.9 33.9Q93.6 34.7 91.5 35.4Q89.5 36.2 86.8 35.4Q84.1 34.7 83.0 32.4Q81.8 30.1 82.5 28.4Q83.2 26.7 84.1 25.8Q84.9 24.9 86.7 24.3Z M91.9 11.3Q92.6 11.2 93.5 11.5Q94.5 11.8 93.1 12.7Q91.8 13.7 91.3 14.5Q90.9 15.4 90.9 16.0Q90.9 16.6 91.9 17.4Q92.8 18.3 92.8 18.8Q92.7 19.3 91.9 19.5Q91.1 19.7 89.8 18.5Q88.5 17.4 88.3 16.4Q88.1 15.4 89.7 13.5Q91.2 11.5 91.9 11.3Z"
    />
  </svg>
);

/** Logo Maxima Racing Oils (óvalo con franjas + MAXIMA + RACING OILS). */
export const LogoMaxima: React.FC<BrandLogoProps> = ({ className = 'h-10 w-auto' }) => {
  const uid = useId().replace(/:/g, '');
  const ovalClipId = `maxima-oval-${uid}`;
  const wordMaskId = `maxima-word-${uid}`;
  return (
    <svg
      viewBox="0 0 264 58"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <clipPath id={ovalClipId}>
          <ellipse cx="45" cy="29" rx="40" ry="20" transform="rotate(-5 45 29)" />
        </clipPath>
        {/* Recorte transparente para las letras oscuras dentro de MAXIMA */}
        <mask id={wordMaskId}>
          <rect x="0" y="0" width="264" height="58" fill="white" />
          {/* M */}
          <path
            fill="black"
            d="M80 36L89 17H98L97.5 29L106.5 17H115.5L109.5 36H102.5L106 24.5L97.2 36H92.2L91.8 24.5L86.8 36H80Z"
          />
          {/* A */}
          <path
            fill="black"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M113 36L127.5 17H137.5L135.5 36H128.5L129 32H121.8L119 36H113ZM124.5 28H129.5L130.2 21.8L124.5 28Z"
          />
          {/* X */}
          <path
            fill="black"
            d="M140 36L151.5 26L145 17H153.5L157.2 22.8L163.5 17H171.8L160.5 26.5L167.2 36H158.8L154.8 29.8L148 36H140Z"
          />
          {/* I */}
          <path fill="black" d="M171.5 36L178.5 17H186.5L179.5 36H171.5Z" />
          {/* M */}
          <path
            fill="black"
            d="M184.5 36L193.5 17H202.5L202 29L211 17H220L214 36H207L210.5 24.5L201.7 36H196.7L196.3 24.5L191.3 36H184.5Z"
          />
          {/* A */}
          <path
            fill="black"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M218 36L232.5 17H242.5L240.5 36H233.5L234 32H226.8L224 36H218ZM229.5 28H234.5L235.2 21.8L229.5 28Z"
          />
        </mask>
      </defs>

      <g mask={`url(#${wordMaskId})`}>
        {/* Interior gris del óvalo + franjas racing */}
        <g clipPath={`url(#${ovalClipId})`}>
          <rect x="0" y="0" width="96" height="58" fill="currentColor" fillOpacity="0.3" />
          <polygon points="8,37 32,21 24,37" fill="currentColor" />
          <polygon points="28,37 40,10 58,10 46,37" fill="currentColor" />
          <polygon points="52,37 64,10 82,10 70,37" fill="currentColor" />
          <rect x="8" y="36.5" width="76" height="4" fill="currentColor" />
        </g>

        {/* Borde exterior del óvalo */}
        <ellipse
          cx="45"
          cy="29"
          rx="40"
          ry="20"
          transform="rotate(-5 45 29)"
          stroke="currentColor"
          strokeWidth="3.1"
        />

        {/* Marco del wordmark MAXIMA */}
        <path
          fill="currentColor"
          d="M76 39L87 14H119L118 18L124 14H141L140.5 18L143 14H157L158.5 17L162.5 14H190L189 17.5L192 14H224L223 18L229 14H246L243.5 39H76Z"
        />
      </g>

      {/* Barra inferior continua bajo MAXIMA */}
      <path fill="currentColor" d="M73 37.5H245L244 40.5H72L73 37.5Z" />

      {/* Subtítulo RACING OILS */}
      <text
        x="162"
        y="52.5"
        textAnchor="middle"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.95"
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="12.5"
        letterSpacing="2.4"
      >
        RACING OILS
      </text>
    </svg>
  );
};

/** Logo NPC (Nippon Piston Company Japan — sello circular). */
export const LogoNPC: React.FC<BrandLogoProps> = ({ className = 'h-14 w-auto' }) => {
  const uid = useId().replace(/:/g, '');
  const topArcId = `npc-top-${uid}`;
  const botArcId = `npc-bot-${uid}`;
  const ringMaskId = `npc-mask-${uid}`;
  const innerMaskId = `npc-inner-mask-${uid}`;
  const innerClipId = `npc-inner-${uid}`;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <path id={topArcId} d="M 13.8,60 A 46.2,46.2 0 1,1 106.2,60" />
        <path id={botArcId} d="M 8.5,60 A 51.5,51.5 0 1,0 111.5,60" />

        <mask id={ringMaskId}>
          <rect x="0" y="0" width="120" height="120" fill="black" />
          <circle cx="60" cy="60" r="56" fill="white" />
          <circle cx="60" cy="60" r="41.5" fill="black" />
          <text
            fill="black"
            fontFamily="'Barlow Condensed', sans-serif"
            fontWeight="800"
            fontSize="7.2"
            letterSpacing="0.8"
          >
            <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
              NIPPON PISTON COMPANY JAPAN
            </textPath>
          </text>
          <text
            fill="black"
            fontFamily="'Barlow Condensed', sans-serif"
            fontWeight="800"
            fontSize="6.6"
            letterSpacing="0.55"
          >
            <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
              QUALITY ENGINE PARTS GUARANTEED
            </textPath>
          </text>
          <circle cx="11.2" cy="60" r="2.2" fill="black" />
          <circle cx="108.8" cy="60" r="2.2" fill="black" />
        </mask>

        <clipPath id={innerClipId}>
          <circle cx="60" cy="60" r="39" />
        </clipPath>

        {/* Máscara para recortar los 4 aros de pistón en transparente */}
        <mask id={innerMaskId}>
          <rect x="0" y="0" width="120" height="120" fill="white" />
          <path d="M21 71 Q60 85 99 71" stroke="black" strokeWidth="1.6" fill="none" />
          <path d="M21 75.5 Q60 89.5 99 75.5" stroke="black" strokeWidth="1.6" fill="none" />
          <path d="M21 80 Q60 94 99 80" stroke="black" strokeWidth="1.6" fill="none" />
          <path d="M21 84.5 Q60 98.5 99 84.5" stroke="black" strokeWidth="1.6" fill="none" />
        </mask>
      </defs>

      {/* Anillo exterior con texto curvo en negativo */}
      <circle cx="60" cy="60" r="56" fill="currentColor" mask={`url(#${ringMaskId})`} />

      {/* Núcleo interior del pistón */}
      <g clipPath={`url(#${innerClipId})`} mask={`url(#${innerMaskId})`}>
        <path d="M20 20 H100 V36 Q60 22 20 36 Z" fill="currentColor" />
        <path d="M20 68 Q60 80 100 68 V102 H20 Z" fill="currentColor" />
      </g>

      {/* Sigla NPC central */}
      <text
        x="60"
        y="67.5"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
        fontWeight="900"
        fontSize="30"
        letterSpacing="-1.2"
      >
        NPC
      </text>
    </svg>
  );
};
