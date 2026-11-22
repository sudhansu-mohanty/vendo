"use client"

import { useEffect, useRef, useId } from "react"

interface SquigglyMarqueeProps {
  /** Text to scroll. Add " • " separators, e.g. "What is Vendo?  •  Why should you care?  •  " */
  text: string
  /** SVG units per second. Default 55. */
  speed?: number
  ribbonColor?: string
  textColor?: string
  /** SVG font-size in viewBox units. Default 70. */
  fontSize?: number
  height?: string
  /**
   * Font family for the scrolling text.
   * Default is DM Sans. When you download your new font, load it in
   * app/layout.tsx (same way as the other fonts) and pass its CSS variable here.
   * e.g. fontFamily="var(--font-your-font), 'Your Font', sans-serif"
   */
  fontFamily?: string
}

/**
 * Orange squiggly ribbon with text scrolling along its curve.
 *
 * HOW IT WORKS
 * ─────────────
 * 1. SVG textPath — text follows a <path> defined in <defs>.
 *
 * 2. Single-panel seamless loop — one long text string (phrase × 4).
 *    The rAF loop decreases startOffset by `speed` SVG units per second.
 *    When startOffset hits -phraseLength, we add phraseLength back — this
 *    jumps exactly one repetition forward in the string, so the visible
 *    characters are identical before and after the jump. Seamless, no overlap.
 *
 *    Two-panel systems need gap = total text length (reps × phraseLength).
 *    Getting that calculation wrong (gap < text length) is what caused both
 *    panels to appear on screen at once. Single-panel avoids this entirely.
 *
 * 3. document.fonts.ready — we wait for dmsans to load before measuring
 *    phraseLength with getComputedTextLength(). Without this, the browser
 *    measures using a narrow fallback font and returns a wrong (small) value.
 */
export function SquigglyMarquee({
  text,
  speed = 55,
  ribbonColor = "#f97316",
  textColor = "#fff",
  fontSize = 70,
  height = "clamp(260px, 34vw, 480px)",
  fontFamily = "var(--font-dm-sans), 'DM Sans', sans-serif",
}: SquigglyMarqueeProps) {
  const uid    = useId().replace(/:/g, "")
  const tpRef  = useRef<SVGTextPathElement>(null)
  const rafRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    const pathEl = document.getElementById(`${uid}-center`) as SVGPathElement | null
    const svgEl  = pathEl?.closest("svg") as SVGSVGElement | null
    const tp     = tpRef.current
    if (!pathEl || !svgEl || !tp) return

    let cancelled = false

    document.fonts.ready.then(() => {
      if (cancelled) return

      // Measure one phrase's advance width using a temporary off-screen text
      // element. Must be done after fonts load — before that, the browser uses
      // a fallback font and getComputedTextLength() returns the wrong value.
      const temp = document.createElementNS("http://www.w3.org/2000/svg", "text")
      temp.setAttribute("font-size", String(fontSize))
      temp.setAttribute("font-family", fontFamily)
      temp.style.visibility = "hidden"
      temp.textContent = text
      svgEl.appendChild(temp)
      const phraseLength = temp.getComputedTextLength()
      svgEl.removeChild(temp)

      // Fallback if font still returned 0 (edge case on some browsers)
      const step = phraseLength > 0 ? phraseLength : 2000

      let offset = 0
      let prev   = 0

      function tick(now: number) {
        const dt = prev ? (now - prev) / 1000 : 0
        prev = now
        offset -= speed * dt

        // Seamless reset: jump forward by exactly one phrase.
        // The characters at every visible path position are unchanged because
        // the text string is phrase.repeat(4) — position X and X+phraseLength
        // always have the same character.
        if (offset <= -step) offset += step

        tp?.setAttribute("startOffset", String(offset))
        rafRef.current = requestAnimationFrame(tick)
      }

      rafRef.current = requestAnimationFrame(tick)
    })

    return () => {
      cancelled = true
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current)
    }
  }, [speed, uid, text, fontSize])

  // 4 repetitions: at any offset in [-phraseLength, 0] the text at positions
  // [offset, offset + 4*phraseLength] always covers the full visible path.
  const repeated = text.repeat(4)

  const clipA    = `${uid}-clip-a`
  const clipB    = `${uid}-clip-b`
  const centerId = `${uid}-center`

  return (
    <div style={{ position: "relative", width: "100%", overflow: "hidden", marginBottom: -2 }}>
      <svg
        viewBox="200 1030 1900 520"
        style={{ display: "block", width: "100%", height }}
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={clipA}>
            <path d="M 55 762 L 2318 762 L 2318 1713 L 55 1713 Z" clipRule="nonzero" />
          </clipPath>
          <clipPath id={clipB}>
            <path d="M -0.00390625 1682.378906 L 899.375 0.109375 L 2337.636719 769.035156 L 1438.257812 2451.304688 Z" clipRule="nonzero" />
          </clipPath>

          {/* Spine the text follows — runs through the visual centre of the ribbon */}
          <path
            id={centerId}
            fill="none"
            d="M 250 1350 C 350 1310 700 1250 1150 1270 C 1350 1272 2000 1118 2200 900"
          />
        </defs>

        {/* Orange ribbon fill */}
        <g clipPath={`url(#${clipA})`}>
          <g clipPath={`url(#${clipB})`}>
            <path
              fill={ribbonColor}
              fillOpacity="1"
              fillRule="nonzero"
              d="M 66.21875 1712.007812 C 52.136719 1708.941406 45.496094 1646.917969 84.988281 1547.726562 C 123.136719 1451.921875 216.878906 1309.832031 396.160156 1231.019531 C 507.378906 1183.464844 631.425781 1165.460938 765.007812 1167.152344 C 880.214844 1167.792969 996.75 1180.585938 1111.183594 1181.941406 C 1123.5 1182.109375 1135.863281 1182.136719 1148.269531 1182.019531 C 1495.355469 1178.738281 1786.261719 1065.285156 1988.722656 954.800781 C 2188.820312 845.605469 2299.140625 748.289062 2315.824219 764.382812 C 2332.507812 780.480469 2250.421875 911.019531 2052.457031 1055.007812 C 1852.148438 1200.703125 1537.570312 1345.902344 1149.941406 1349.9375 C 1136.132812 1350.082031 1122.363281 1350.042969 1108.644531 1349.820312 C 981.890625 1347.527344 866.394531 1332.207031 761.15625 1327.558594 C 639.144531 1323.105469 537.207031 1329.011719 446.695312 1360.289062 C 303.425781 1407.589844 207.507812 1511.898438 155.246094 1585.277344 C 101.070312 1661.339844 80.300781 1715.074219 66.21875 1712.007812 Z"
            />
          </g>
        </g>

        {/* Single scrolling text panel */}
        <text
          fill={textColor}
          fontSize={fontSize}
          fontFamily={fontFamily}
          dominantBaseline="middle"
        >
          <textPath ref={tpRef} href={`#${centerId}`} startOffset="0">
            {repeated}
          </textPath>
        </text>
      </svg>
    </div>
  )
}
