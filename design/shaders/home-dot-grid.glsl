precision mediump float;
/** @label Background @color */
uniform vec3 u_background;
/** @label Dot color @color */
uniform vec3 u_dot;
/** @label Dot spacing @default 24 */
uniform float u_spacing;
void main() {
  vec2 cell = mod(gl_FragCoord.xy, u_spacing) - vec2(u_spacing * 0.5);
  float dot = 1.0 - smoothstep(0.45, 0.95, length(cell));
  gl_FragColor = vec4(mix(u_background, u_dot, dot * 0.48), 1.0);
}
