// GENERATED from Sources/Shaders/CRTShader.metal by Tools/make-web-shaders.py. Do not edit.

const BLINKY_SHADERS = {

vertex: `#version 300 es
// u_flip = 1 when drawing to the screen (GL's origin is bottom-left), 0 when
// drawing into a texture, so row 0 is always the top line of text.
uniform float u_flip;
out vec2 v_uv;
void main() {
    vec2 p = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    v_uv = vec2(p.x, mix(p.y, 1.0 - p.y, u_flip));
}
`,

crt: `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D tex;
uniform sampler2D persistTex;
uniform sampler2D glowNear;
uniform sampler2D glowMid;
uniform sampler2D glowWide;
uniform vec4 u_textColor;
uniform vec4 u_backgroundColor;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_curvature;
uniform float u_scanlineIntensity;
uniform float u_scanlineWidth;
uniform float u_glowAmount;
uniform float u_flickerIntensity;
uniform float u_rgbMaskIntensity;
uniform float u_burnInAmount;
uniform float u_jitterAmount;
uniform float u_backlightAmount;
uniform float u_degaussTime;
uniform float u_chromaticAberration;
uniform float u_noiseAmount;
uniform float u_halation;
uniform float u_glowingLine;
uniform float u_horizontalSync;
uniform vec4 u_cursorRect;
uniform float u_cursorStyle;
uniform float u_cursorBlinkRate;
uniform float u_cursorVisible;
uniform vec4 u_focusRect;
uniform float u_pixelScale;
uniform float u_bezel;
uniform float u_frameStep;
uniform float u_overscan;
uniform float u_collapse;
uniform float u_alarm;

float sq(float x) { return x * x; }

// Cheap deterministic hash, [0,1).
float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float hash11(float x) {
    return fract(sin(x * 12.9898) * 43758.5453);
}

// Barrel distortion modeling a curved CRT face.
vec2 barrelDistort(vec2 uv, float curvature) {
    vec2 c = uv * 2.0 - 1.0;
    float r2 = dot(c, c);
    c *= 1.0 + curvature * r2 * 0.5;
    return c * 0.5 + 0.5;
}

vec3 toDisplay(vec3 linear) {
    return pow(max(linear, vec3(0.0)), vec3(1.0 / 2.2));
}

float tvGlow = 0.0;

vec2 switchOff(vec2 cuv) {
    float fall = 1.0 - pow(1.0 - clamp(u_collapse / 0.45, 0.0, 1.0), 3.0);
    vec2 size = vec2(1.0 - smoothstep(0.40, 0.80, u_collapse), 1.0 - fall);
    size = max(size, vec2(0.0015, 0.003));
    vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
    vec2 beyond = max(abs(cuv - 0.5) - size * 0.5, 0.0) * aspect;
    float d = length(beyond);
    tvGlow = (exp(-d * 160.0) * 0.9 + exp(-d * 18.0) * 0.22)
           * smoothstep(0.10, 0.45, u_collapse) * (1.0 - smoothstep(0.80, 1.0, u_collapse));
    return (cuv - 0.5) / size + 0.5;
}

vec4 shade() {
    vec2 uv = v_uv;

    // 1) Curvature
    vec2 cuv = (barrelDistort(uv, u_curvature) - 0.5) / u_overscan + 0.5;

    // Monitor frame. 'sd' is the distance outside a rounded-corner screen, in
    // screen heights (negative = on the glass).
    vec3 frameColor = vec3(0.0);
    float frameMix = 0.0;
    if (u_bezel > 0.5) {
        vec2 size = u_resolution / min(u_resolution.x, u_resolution.y);
        const float radius = 0.045;
        vec2 q = abs(cuv - 0.5) * size - (size * 0.5 - radius);
        float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - radius;
        float aa = 1.5 * length(vec2(dFdx(sd), dFdy(sd)));
        frameMix = smoothstep(-aa, aa, sd);

        // Dark plastic, a little lighter toward the top, catching the glow
        // of whatever is on screen nearby (mirrored across the edge).
        vec2 mirrored = 1.0 - abs(1.0 - abs(cuv));
        // Only a little of the background's own light counts, or themes with
        // a lit background would turn the frame into a neon sign.
        vec3 bg = pow(u_backgroundColor.rgb, vec3(2.2));
        vec3 spill = max(textureLod(glowWide, mirrored, 0.0).rgb - bg, vec3(0.0))
                     + bg * 0.10;
        vec3 ink = pow(u_textColor.rgb, vec3(2.2));
        float d = max(sd, 0.0);
        vec3 lit = vec3(0.0042, 0.0042, 0.0040) * (1.0 - 0.55 * uv.y)
                         * smoothstep(0.0, 0.012, d)
                   + spill * exp(-d * 14.0) * 1.6
                   + ink * exp(-d * 38.0) * 0.014;
        float grain = (hash21(floor(uv * u_resolution)) - 0.5) * 0.008;
        frameColor = toDisplay(lit) + grain;
        if (frameMix >= 1.0) { return vec4(frameColor, 1.0); }
    } else if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) {
        // No frame: a nearly-black surround with a faint glow leaking out.
        vec2 d = vec2(max(0.0, max(-cuv.x, cuv.x - 1.0)),
                          max(0.0, max(-cuv.y, cuv.y - 1.0)));
        float leak = exp(-length(d) * 60.0);
        return vec4(u_textColor.rgb * u_backlightAmount * 0.05 * leak
                      + vec3(0.005), 1.0);
    }

    if (u_collapse > 0.0) {
        cuv = switchOff(cuv);
        if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0)
            return vec4(frameColor * frameMix, 1.0);
    }

    vec2 texel = 1.0 / u_resolution;

    // 2) Per-scanline horizontal sync jitter
    //    Most scanlines stay at 0; a few drift a couple pixels. Threshold a
    //    noise value so jitter is *occasional* rather than constant shimmer.
    float scanY = floor(cuv.y * u_resolution.y);
    float jNoise = hash11(scanY * 0.137 + floor(u_time * 30.0) * 0.91);
    float jKick  = max(0.0, jNoise - 0.985) * 60.0;        // rare big spikes
    float jSoft  = (hash11(scanY * 0.073 + u_time * 0.4) - 0.5) * 0.5;
    float jitterPx = (jKick + jSoft) * u_jitterAmount * 4.0;
    cuv.x += jitterPx * texel.x;

    // Occasional whole-frame horizontal sync wobble.
    float wobble = (hash11(floor(u_time * 1.7)) - 0.5);
    if (abs(wobble) > 0.42) {
        cuv.x += sign(wobble) * (abs(wobble) - 0.42) * u_jitterAmount * 0.02;
    }

    // 2a) Degauss — "screen reset" glitch. Vertical sync drops: the image
    //     jumps to wildly different vertical offsets in rapid succession
    //     during the first 280 ms, then wobbles + recovers for ~1.25s.
    //
    //     Crucially we accumulate the displacement into a *separate* offset
    //     vector instead of mutating cuv directly — that way the persistence
    //     pass can sample at the un-shaken position later, leaving the
    //     burn-in ghost frozen in place while the live text bounces around.
    float degaussElapsed = -1.0;
    float degaussChaos   = 0.0;
    vec2 degaussOffset = vec2(0.0);
    if (u_degaussTime > 0.0) {
        degaussElapsed = u_time - u_degaussTime;
        if (degaussElapsed >= 0.0 && degaussElapsed <= 1.5) {
            float t = degaussElapsed / 1.5;
            degaussChaos = pow(1.0 - t, 2.6);

            // Discrete vertical jumps during the first 280 ms.
            // Each "phase" holds ~40 ms so it reads as a jolt, not smear.
            if (degaussElapsed < 0.28) {
                float phase = floor(degaussElapsed * 25.0);
                float jumpY = (hash11(phase * 1.31 + u_degaussTime) - 0.5);
                float jumpX = (hash11(phase * 7.13 + u_degaussTime) - 0.5);
                degaussOffset.y += jumpY * 0.50 * degaussChaos;
                degaussOffset.x += jumpX * 0.06 * degaussChaos;
            }

            // Continuous wobble across the whole event (decaying).
            degaussOffset.x += sin(cuv.y * 40.0 + degaussElapsed * 65.0)
                               * degaussChaos * 0.030;

            // Per-scanline horizontal break-up. Reduced amplitude so the
            // image jumps mostly as blocks, not as a smear of independent
            // scanlines — keeps text readable through the chaos.
            float scanKick = hash11(scanY * 0.013
                                    + floor(degaussElapsed * 180.0));
            degaussOffset.x += (scanKick - 0.5) * degaussChaos * 0.018;

            cuv += degaussOffset;
        } else {
            degaussElapsed = -1.0;
        }
    }
    // The "stable" UV — what the burn-in / persistence sample uses, so the
    // ghost stays put while the live image is being shaken.
    vec2 cuvStable = cuv - degaussOffset;

    // 2b) Horizontal sync — analog "warmth wobble". Three out-of-phase sin
    //     waves at different frequencies and drift rates summed, then gated
    //     by a soft envelope so the wobble *comes and goes* (not a constant
    //     digital hum). Real CRTs aren't permanently mis-tuned — they breathe.
    {
        float w1 = sin((cuv.y * 6.5  + u_time * 0.31) * 1.0);
        float w2 = sin((cuv.y * 11.0 - u_time * 0.18) * 1.0) * 0.55;
        float w3 = sin((cuv.y * 23.0 + u_time * 0.74) * 1.0) * 0.30;
        // Slow amplitude envelope (~3.5s cycle). pow(1.2) keeps it mostly
        // above 0.3 — wobble is *present* most of the time, only briefly
        // calm. Tube-amp behaviour, not perfectly tuned digital signal.
        float env = 0.5 + 0.5 * sin(u_time * 0.28);
        env = pow(env, 1.2);
        env = max(env, 0.30);
        // Per-scanline grain so the wobble isn't perfectly smooth.
        float grain = (hash11(scanY * 0.041 + floor(u_time * 4.0) * 0.13) - 0.5) * 0.5;
        float syncWave = (w1 + w2 + w3 + grain) * env;
        cuv.x += syncWave * u_horizontalSync * 0.0055;
    }

    // 3) Chromatic aberration: radial RGB split, stronger at edges.
    vec2 fromCenter = cuv - 0.5;
    float radial = length(fromCenter);
    vec2 caDir  = normalize(fromCenter + vec2(1e-6));
    float caStrength = u_chromaticAberration * (0.0015 + radial * 0.004);
    // During degauss, colour separation goes wild — RGB channels smear hard
    // because the magnetic field is briefly disrupting the electron gun.
    if (degaussElapsed >= 0.0) {
        caStrength += 0.014 * degaussChaos;
    }

    // 3b) Phosphor sub-pixel scatter — a *tiny* per-pixel UV jitter so
    //     glyph edges don't read as perfectly-rasterised pixels. Scaled by
    //     noiseAmount so the slider controls how rough the text feels.
    //     Only applied to the live text sample — glow/halation/persistence
    //     read at the un-jittered cuv so the bloom stays smooth.
    vec2 scatterUV = (vec2(hash21(cuv * 320.0 + u_time * 3.1),
                               hash21(cuv * 320.0 - u_time * 2.7)) - 0.5)
                       * texel * u_noiseAmount * 0.8;
    vec2 textUV = cuv + scatterUV;

    float r = textureLod(tex, textUV - caDir * caStrength, 0.0).r;
    float g = textureLod(tex, textUV, 0.0).g;
    float b = textureLod(tex, textUV + caDir * caStrength, 0.0).b;
    vec3 base = vec3(r, g, b);

    // 3c) Phosphor brightness scatter — vary lit-pixel intensity slightly
    //     per-frame at high spatial frequency. Makes text feel like analog
    //     phosphor rather than clean rasterised glyphs. Gated by luma so
    //     dark areas (no text) aren't shimmering.
    float lumin = max(base.r, max(base.g, base.b));
    float scatter = (hash21(cuv * 380.0 + floor(u_time * 7.0) * 0.41) - 0.5);
    base *= 1.0 + scatter * u_noiseAmount * 0.55 * smoothstep(0.02, 0.30, lumin);

    // 4) Glow, tightest to widest: a bright edge on the letters, a soft halo,
    //    and a broad pool of light spilling into the dark around the words.
    //    The background is removed from the wide pool so themes with a lit
    //    background (Commodore 64) don't wash out.
    vec3 tight = toDisplay(textureLod(glowNear, cuv, 0.0).rgb);
    vec3 halo  = toDisplay(textureLod(glowMid, cuv, 0.0).rgb);
    vec3 pool  = max(textureLod(glowWide, cuv, 0.0).rgb
                       - pow(u_backgroundColor.rgb, vec3(2.2)), vec3(0.0));

    // 4a) Focus highlight — dim ONLY the live text base outside the focused
    //     paragraph's vertical band. Everything else (tight glow, halo
    //     halation, wide haze, burn-in, backlight, scan beam) stays full
    //     intensity so empty regions and the gaps between paragraphs keep
    //     the same ambient warmth as the rest of the screen. Dimming any of
    //     the glow layers produces hard-edged darker bands wherever a
    //     paragraph break sits inside the fade zone — that was the
    //     "dark band around paragraph spacing" bug.
    //
    //     Effect is therefore: focused paragraph text reads at full ink;
    //     unfocused paragraph text is faded (text base at 0.55) but its
    //     glow halo continues to read normally, so the text looks
    //     "ghostly" rather than "blacked out."
    //
    //     focusRect.w == 0 disables the effect entirely.
    float focusDim = 1.0;
    if (u_focusRect.w > 0.001) {
        float fyMin = u_focusRect.y;
        float fyMax = u_focusRect.y + u_focusRect.w;
        float fade  = 0.04; // softer-edged but not so wide it overlaps thin bands
        // Hard plateau inside the band; symmetric fade out. min() keeps the
        // peak at exactly 1.0 even when the band is only one line tall.
        float aboveTop = smoothstep(fyMin - fade, fyMin, cuvStable.y);
        float belowBot = 1.0 - smoothstep(fyMax, fyMax + fade, cuvStable.y);
        // smoothstep already returns [0,1]; min of two [0,1] values is [0,1].
        float inside   = min(aboveTop, belowBot);
        focusDim = mix(0.55, 1.0, inside);
    }

    float light = smoothstep(0.35, 0.70, dot(u_backgroundColor.rgb, vec3(0.299, 0.587, 0.114)));
    tight = max(tight - u_backgroundColor.rgb * light, 0.0);
    halo  = max(halo  - u_backgroundColor.rgb * light, 0.0);

    vec3 color = base * focusDim
                 + tight * u_glowAmount * 1.4
                 + halo  * u_halation   * 1.1;
    // Light adds up linearly, so the pool is mixed in linear space.
    color = toDisplay(pow(color, vec3(2.2)) + pool * u_halation * 1.5);

    // 4b) Burn-in / phosphor persistence — a soft underlay of the historical
    //     bright pixels, decayed each frame in the persistence pass. Tinted
    //     toward the text color so it reads as glow, not a second image.
    //
    //     We sample at 'cuvStable' (un-shaken) so during a degauss event the
    //     ghost stays frozen in its original position while the live image
    //     bounces around. We also crank the contribution during chaos so the
    //     "memory" reads as the dominant on-screen content for a moment —
    //     this is the visual that ties degauss + burn-in together.
    vec3 burn = textureLod(persistTex, cuvStable, 0.0).rgb;
    float ghost = textureLod(persistTex, cuvStable, 0.0).a;
    float burnBoost = 1.0 + degaussChaos * 4.5;
    // Burn-in stays at full intensity regardless of focus — phosphor
    // ghosts are a "history of what was bright," and dimming them produces
    // visible discontinuities as the cursor moves between paragraphs.
    color += burn * u_textColor.rgb * u_burnInAmount * 0.65 * burnBoost
           + ghost * u_textColor.rgb * (sqrt(u_burnInAmount) * 0.80 + u_alarm * 0.45) * burnBoost * (1.0 - light);
    color = mix(color, u_textColor.rgb, min(1.0, ghost * sqrt(u_burnInAmount) * 0.80 * burnBoost) * light);

    // 5) Ambient phosphor backlight — *very* subtle screen-fill in the text
    //    color. Heavy backlight makes the whole screen feel tinted; we want
    //    the glow to read as coming from the text, not from the panel.
    color += u_textColor.rgb * u_backlightAmount * 0.06;

    // 5b) Glowing scan beam — a soft horizontal band that drifts down the
    //     screen, simulating the electron-gun refresh cycle. Below the band:
    //     "freshly painted" pixels read as slightly brighter. At the band
    //     itself: a sharp bright peak. Cycles every ~5.5 seconds.
    {
        float cycle = fract(u_time * 0.18);
        float beamY = cycle;
        float fresh = smoothstep(beamY - 0.20, beamY, cuv.y) * 0.40;
        float peak  = exp(-sq((cuv.y - beamY) / 0.045));
        float beam  = fresh + peak;
        color += u_textColor.rgb * beam * u_glowingLine * 0.30;
    }

    // 5c) Cursor (drawn here so it inherits scanlines, mask, flicker
    //     downstream — but not burn-in, since this pass runs after the
    //     persistence pass which only sees the bare text bitmap).
    if (u_cursorVisible > 0.5
        && u_cursorRect.z > 0.001 && u_cursorRect.w > 0.001) {
        vec2 cMin = u_cursorRect.xy;
        vec2 cMax = cMin + u_cursorRect.zw;

        // Blink — at rate 0 the cursor stays solid.
        float rate = max(0.0, u_cursorBlinkRate);
        float blink = (rate < 0.01)
                    ? 1.0
                    : step(-0.25, sin(u_time * 6.2831853 * rate));

        bool inside = (cuv.x >= cMin.x && cuv.x <= cMax.x &&
                       cuv.y >= cMin.y && cuv.y <= cMax.y);

        if (inside) {
            // Normalize position within the cursor rect [0,1] x [0,1].
            float ix = (cuv.x - cMin.x) / max(0.0001, u_cursorRect.z);
            float iy = (cuv.y - cMin.y) / max(0.0001, u_cursorRect.w);
            float alpha = 0.0;
            if (u_cursorStyle < 0.5) {
                // Block — full rect.
                alpha = 1.0;
            } else if (u_cursorStyle < 1.5) {
                // Underline — bottom ~22% of the rect.
                alpha = step(0.78, iy);
            } else {
                // Beam — leftmost ~14% of the rect.
                alpha = step(ix, 0.14);
            }
            if (alpha > 0.0) {
                color = mix(color, u_textColor.rgb * 1.10, alpha * blink * 0.88);
            }
        } else if (u_cursorStyle < 0.5) {
            // Phosphor halo — only for block cursor (underline/beam are too
            // thin for a halo to read well).
            vec2 nearest = clamp(cuv, cMin, cMax);
            float d = length((cuv - nearest) * vec2(1.0, 0.65));
            float halo = exp(-d * 220.0);
            color += u_textColor.rgb * halo * 0.55 * blink;
        }
    }

    // 6) Scanlines — sized in points so they stay visible on Retina screens,
    //    never finer than 3 pixels (below that they alias into moiré).
    //    Bright areas bloom over the gaps, as a real electron beam does, which
    //    keeps text solid.
    float period = max(2.5 * u_pixelScale * u_scanlineWidth, 3.0);
    float linePhase = cuv.y * u_resolution.y / period * 6.2831853;
    float beamLum = clamp(max(color.r, max(color.g, color.b)), 0.0, 1.0);
    float scan = pow(0.5 + 0.5 * cos(linePhase), mix(1.5, 0.75, beamLum));
    color *= mix(1.0, scan, u_scanlineIntensity);

    // 7) RGB aperture grille — visible vertical stripes at sub-pixel density.
    float colF = cuv.x * u_resolution.x / 2.0;
    int colIdx = int(floor(colF));
    int m = colIdx - 3 * (colIdx / 3);
    float k = u_rgbMaskIntensity * 0.55;
    vec3 mask;
    if      (m == 0) mask = vec3(1.0 + k, 1.0 - k * 0.7, 1.0 - k * 0.7);
    else if (m == 1) mask = vec3(1.0 - k * 0.7, 1.0 + k, 1.0 - k * 0.7);
    else             mask = vec3(1.0 - k * 0.7, 1.0 - k * 0.7, 1.0 + k);
    color *= mask;

    // 8) Flicker — three layered components for an authentic AC-mains feel:
    //    (a) slow brightness pump, ~1.3Hz
    //    (b) high-frequency shimmer at 23Hz, low amplitude
    //    (c) a downward-drifting roll bar (a soft band of extra brightness)
    float pump    = 1.0 - u_flickerIntensity * 0.18 *
                    (0.5 + 0.5 * sin(u_time * 6.2831853 * 1.3));
    float shimmer = 1.0 - u_flickerIntensity * 0.06 *
                    sin(u_time * 6.2831853 * 23.0);
    float rollY = fract(cuv.y - u_time * 0.18);
    float band  = exp(-sq((rollY - 0.5) * 4.5));
    float roll  = 1.0 + u_flickerIntensity * 0.12 * band;
    // Rare bigger blips
    float blip = step(0.985, hash11(floor(u_time * 6.0)))
               * u_flickerIntensity * 0.25;
    color *= pump * shimmer * roll;
    color += color * blip;

    // 8b) Spaceship power fluctuations — irregular brief brightness events
    //     that aren't periodic. Cubed bias around 0 so most "slots" produce
    //     no event; occasional slots produce a noticeable dim or surge.
    //     This is what makes the screen feel like it's on a struggling power
    //     bus rather than a clean digital signal.
    {
        float ePhase = floor(u_time * 6.5);
        float eNoise = hash11(ePhase * 0.29);
        float bias = (eNoise - 0.5) * 2.0;     // [-1, 1]
        float bias3 = bias * bias * bias;       // squashed toward 0
        float t = fract(u_time * 6.5);
        float pulse = exp(-sq((t - 0.5) * 6.0));
        color *= 1.0 + bias3 * pulse * u_flickerIntensity * 0.35;
    }
    {
        // A second, slower channel of events at a different (incommensurate)
        // rate. Two independent random processes mixing produces output that
        // never feels rhythmic.
        float ePhase = floor(u_time * 2.7);
        float eNoise = hash11(ePhase * 1.13 + 7.0);
        float bias = (eNoise - 0.5) * 2.0;
        float bias3 = bias * bias * bias;
        float t = fract(u_time * 2.7);
        float pulse = exp(-sq((t - 0.5) * 4.5));
        color *= 1.0 + bias3 * pulse * u_flickerIntensity * 0.22;
    }

    // 8b) Tube-amp warmth — two slow incommensurate sin waves modulating the
    //     final brightness by ±~3%. Below the conscious threshold of "flicker"
    //     but the eye reads it as analog liveness. The pattern never repeats
    //     because 0.42 / 0.18 is irrational-ish, so the screen is never
    //     mathematically static.
    float warm = 1.0 + 0.022 * sin(u_time * 0.42 + 1.7);
    warm      *= 1.0 + 0.014 * sin(u_time * 0.18 + 3.4);
    color *= warm;

    // 9) Vignette
    vec2 vc = cuv * 2.0 - 1.0;
    float vig = 1.0 - dot(vc, vc) * (u_bezel > 0.5 ? 0.55 : 0.40) * (1.0 - 0.5 * light);
    color *= clamp(vig, 0.0, 1.0);

    // 10) Film grain / noise — two layers:
    //     (a) Fine high-frequency grain (like analog-tape dust). Stronger in
    //         dark areas, less on bright text — matches real CRT noise floor.
    //     (b) Coarser low-frequency luma blotches at low amplitude — gives a
    //         "dusty" feel, not just flat noise.
    float darknessMask = 1.0 - smoothstep(0.05, 0.35,
                                          max(color.r, max(color.g, color.b)));
    float fineGrain   = hash21(cuv * u_resolution + u_time * 60.0) - 0.5;
    float coarseGrain = hash21(cuv * 80.0 + u_time * 4.0) - 0.5;
    // Slider: at 1.0 the dark areas can pick up ±~25% noise.
    color += fineGrain   * u_noiseAmount * (0.10 + 0.18 * darknessMask);
    color += coarseGrain * u_noiseAmount * 0.04;

    // 11) Degauss overlay:
    //     (a) Hot white flash for the first ~80 ms (the magnet pulse).
    //     (b) Brightness over-drive during recovery (image is "blown out").
    //     (c) Bright vertical-sync bars at top and bottom of the curved
    //         screen during the chaos phase (image briefly contracts).
    //     (d) Desaturation envelope.
    if (degaussElapsed >= 0.0) {
        float flash = exp(-degaussElapsed * 18.0);
        color = mix(color, vec3(1.55), flash * 0.92);

        color *= 1.0 + degaussChaos * 0.45;

        // Sync bars near the top/bottom edges of the curved screen.
        float barProx = max(smoothstep(0.92, 1.00, cuv.y),
                            1.0 - smoothstep(0.00, 0.08, cuv.y));
        color += u_textColor.rgb * barProx * degaussChaos * 0.85;

        float t = degaussElapsed / 1.5;
        float desat = (1.0 - smoothstep(0.0, 0.7, t)) * 0.45;
        float gray = dot(color, vec3(0.299, 0.587, 0.114));
        color = mix(color, vec3(gray), desat);
    }

    if (u_alarm > 0.0) {
        float lum = max(color.r, max(color.g, color.b));
        vec3 red = lum * mix(vec3(0.95, 0.08, 0.05), vec3(0.62, 0.03, 0.03), light);
        red += vec3(0.05, 0.42, 0.30) * sq(sq(min(lum, 1.0))) * (1.0 - light);   // the letters stay white-hot
        color = mix(color, red, min(1.0, sqrt(u_alarm) * 1.6));   // red even between beats
        float edge = smoothstep(0.0, 1.4, dot(vc, vc));
        color += vec3(0.36, 0.003, 0.010) * u_alarm * (0.30 + 0.70 * edge) * mix(1.0, scan, u_scanlineIntensity);
    }

    return vec4(mix(color, frameColor, frameMix), 1.0);
}

void main() {
    fragColor = shade();
    fragColor.rgb += mix(u_textColor.rgb, vec3(1.0), 0.45) * tvGlow;
}
`,

persistence: `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D textTex;
uniform sampler2D prevPersist;
uniform sampler2D stampTex;
uniform vec4 u_backgroundColor;
uniform float u_burnInAmount;
uniform float u_frameStep;
uniform vec2 u_shift;
uniform vec4 u_stampRect;
uniform vec4 u_textColor;
uniform float u_alarm;
uniform float u_drift;

vec4 shade() {
    vec3 cur  = textureLod(textTex, v_uv, 0.0).rgb;
    vec2 from = (v_uv - 0.5) * (1.0 - u_drift * u_frameStep) + 0.5 + u_shift;
    vec4 before = textureLod(prevPersist, from, 0.0);
    if (from.y < 0.0 || from.y > 1.0) before = vec4(0.0);
    vec3 prev = textureLod(prevPersist, v_uv + u_shift, 0.0).rgb;

    // Map burnInAmount → decay per 1/24s, then scale by the real time since the
    // last frame so ghosts last equally long at 24, 30 and 60 fps.
    float decay = pow(mix(0.80, 0.992, u_burnInAmount), u_frameStep);

    // Subtract background so we don't accumulate the screen's base color.
    vec3 curAboveBG = max(vec3(0.0), cur - u_backgroundColor.rgb);

    // Apply multiplicative decay AND a small linear floor subtraction. Pure
    // multiplicative decay leaves a long, near-zero tail that float precision
    // never quite drives to 0 — so the user sees a permanent faint ghost. The
    // linear floor guarantees the tail hits exactly 0 in finite time.
    vec3 decayed = max(vec3(0.0), prev * decay - vec3(0.004) * u_frameStep);

    vec3 result = max(curAboveBG, decayed);
    float halfLife = 0.4 + 5.0 * u_burnInAmount;   // seconds
    float ghost = max(0.0, before.a * exp2(-u_frameStep / 24.0 / halfLife) - 0.002 * u_frameStep);
    if (u_stampRect.z > 0.0) {
        vec2 at = (from - u_stampRect.xy) / u_stampRect.zw;
        if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0)
            ghost = max(ghost, textureLod(stampTex, at, 0.0).r);
    }
    if (u_alarm > 0.0) {
        vec3 ink = abs(u_textColor.rgb - u_backgroundColor.rgb), here = abs(cur - u_backgroundColor.rgb);
        ghost = max(ghost, min(1.0, (here.r + here.g + here.b) / max(ink.r + ink.g + ink.b, 0.05)) * u_alarm);
    }
    return vec4(result, ghost);
}

void main() { fragColor = shade(); }
`,

downsample: `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D src;
uniform float u_decode;

vec4 shade() {
    vec2 o = 0.5 / vec2(textureSize(src, 0));
    vec3 sum = vec3(0.0);
    for (int y = -1; y <= 1; y += 2) {
        for (int x = -1; x <= 1; x += 2) {
            vec3 c = max(textureLod(src, v_uv + vec2(x, y) * o, 0.0).rgb, vec3(0.0));
            sum += (u_decode > 0.5) ? pow(c, vec3(2.2)) : c;
        }
    }
    return vec4(sum * 0.25, 1.0);
}

void main() { fragColor = shade(); }
`,

blur: `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D src;
uniform vec2 u_step;
uniform float u_sigma;

vec4 shade() {
    int R = int(clamp(ceil(u_sigma * 3.0), 1.0, 16.0));
    vec3 sum = vec3(0.0);
    float wsum = 0.0;
    for (int i = -R; i <= R; ++i) {
        float w = exp(-float(i * i) / (2.0 * u_sigma * u_sigma));
        sum += textureLod(src, v_uv + u_step * float(i), 0.0).rgb * w;
        wsum += w;
    }
    return vec4(sum / wsum, 1.0);
}

void main() { fragColor = shade(); }
`,

};
