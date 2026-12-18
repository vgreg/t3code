import { useEffect, useRef } from "react";
import { observeResize } from "../../lib/observeResize";
import fragment from "./tvSpace.frag?raw";

const vertex = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p, 0., 1.);
}`;

// One oversized triangle casts a ray per pixel. Only a resize or context restore
// needs another draw. The camera moves this distant layer in the compositor.
function sky(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  return program;
}

export function TvSpace() {
  const ref = useRef<HTMLCanvasElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- own the canvas, WebGL resources and resize/context subscriptions
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
    if (!gl) return;
    let program = sky(gl);
    let frame = 0;
    const draw = () => {
      frame = 0;
      if (!program || gl.isContextLost()) return;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(window.devicePixelRatio, 2304 / width, 1440 / height);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(gl.getUniformLocation(program, "resolution"), canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const stop = observeResize(canvas, () => {
      if (!frame) frame = requestAnimationFrame(draw);
    });
    const lost = (event: Event) => event.preventDefault();
    const restore = () => {
      program = sky(gl);
      draw();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restore);
    return () => {
      cancelAnimationFrame(frame);
      stop();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restore);
      gl.deleteProgram(program);
    };
  }, []);
  return <canvas ref={ref} data-tv="space" aria-hidden="true" />;
}
