// Picks WebGPU (full lighting: shadows, sky) or falls back to WebGL2.

import { WorldWebGPURenderer } from "../gfx-webgpu.js";
import { WebGL2LineRenderer } from "../gfx-webgl2.js";

export async function initRenderer(canvas) {
  if (typeof navigator !== "undefined" && navigator.gpu) {
    try {
      let adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        let device = await adapter.requestDevice();
        // ?nocanvas (verification only): skip canvas presentation, render offscreen via capture().
        const noCanvas = new URLSearchParams(location.search).has("nocanvas");
        const context = noCanvas ? { configure() {}, getCurrentTexture: null } : canvas.getContext("webgpu");
        if (context) {
          const format = navigator.gpu.getPreferredCanvasFormat();
          context.configure({ device, format, alphaMode: "opaque" });
          const small = Math.min(window.screen?.width || 1920, window.screen?.height || 1080) < 700;
          const shadowSize = small ? 1024 : 2048;
          let renderer = new WorldWebGPURenderer(device, format, 4, { shadowSize });
          // A lost GPU device (driver reset, tab backgrounded too long, …): rebuild once on the
          // same canvas; if that fails too, keep the last frame and say so.
          let recovering = false;
          const watch = (dev) => {
            dev.lost?.then(async (info) => {
              if (info.reason === "destroyed" || recovering) return;
              recovering = true;
              console.warn("WebGPU device lost, recovering:", info.message);
              try {
                adapter = await navigator.gpu.requestAdapter();
                device = await adapter.requestDevice();
                context.configure({ device, format, alphaMode: "opaque" });
                renderer = new WorldWebGPURenderer(device, format, 4, { shadowSize });
                watch(device);
                recovering = false;
              } catch (err) {
                console.warn("WebGPU could not recover:", err?.message || err);
              }
            });
            dev.addEventListener?.("uncapturederror", (e) => console.error("WebGPU:", e.error?.message));
          };
          watch(device);
          return {
            backend: "WebGPU",
            realShadows: true,
            shadowSize,
            adapter, // keep the adapter reachable: some Chrome builds lose the instance once it is collected
            render(width, height, frame) {
              if (noCanvas || recovering) return;
              const view = context.getCurrentTexture().createView();
              renderer.render(view, width, height, frame);
            },
            // Debug/verification: render a frame offscreen and read it back as a PNG data URL
            // (headless SwiftShader doesn't composite WebGPU canvases into screenshots).
            async capture(width, height, frame) {
              const tex = device.createTexture({
                size: [width, height],
                format,
                usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
              });
              renderer.render(tex.createView(), width, height, frame);
              const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
              const buf = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
              const enc = device.createCommandEncoder();
              enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow }, [width, height]);
              device.queue.submit([enc.finish()]);
              await buf.mapAsync(GPUMapMode.READ);
              const src = new Uint8Array(buf.getMappedRange());
              const img = new ImageData(width, height);
              const bgra = format.startsWith("bgra");
              for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                  const i = y * bytesPerRow + x * 4;
                  const o = (y * width + x) * 4;
                  img.data[o] = src[i + (bgra ? 2 : 0)];
                  img.data[o + 1] = src[i + 1];
                  img.data[o + 2] = src[i + (bgra ? 0 : 2)];
                  img.data[o + 3] = 255;
                }
              }
              buf.unmap();
              buf.destroy();
              tex.destroy();
              const c = document.createElement("canvas");
              c.width = width;
              c.height = height;
              c.getContext("2d").putImageData(img, 0, 0);
              return c.toDataURL("image/png");
            },
          };
        }
      }
    } catch (err) {
      console.warn("WebGPU init failed, falling back to WebGL2:", err);
    }
  }
  const glRenderer = new WebGL2LineRenderer(canvas);
  return {
    backend: "WebGL2",
    realShadows: false,
    render(width, height, frame) {
      glRenderer.render(width, height, frame);
    },
  };
}
