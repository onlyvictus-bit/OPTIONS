/**
 * Experimental opt-in for a renderer that owns its unpack state. Keep only the
 * last slot, at most 1,398,101 cells (grid and score together below 16 MiB). A private
 * bitwise copy survives caller mutation, transfer and reuse of the source.
 * Every new slot, size, context or score allocation starts with a full image.
 */
export class DirtyTextures {
  #slot: WebGLTexture | null = null;
  #width = 0;
  #height = 0;
  #grid: Uint32Array | null = null;
  #score: Uint32Array | null = null;

  clearScore(): void { this.#score = null; }
  drop(texture: WebGLTexture): void {
    if (this.#slot !== texture) return;
    this.#slot = this.#score = this.#grid = null;
  }

  upload(gl: WebGL2RenderingContext, slot: WebGLTexture, src: Float32Array, w: number, h: number, channels: 1 | 2): void {
    const format = channels === 2 ? gl.RG : gl.RED;
    const full = (): void => gl.texImage2D(gl.TEXTURE_2D, 0, channels === 2 ? gl.RG32F : gl.R32F, w, h, 0, format, gl.FLOAT, src);
    if (slot !== this.#slot || w !== this.#width || h !== this.#height) {
      this.#slot = slot;
      this.#width = w; this.#height = h;
      this.#grid = this.#score = null;
    }
    if (gl.isContextLost() || w <= 0 || h <= 0 || w * h * 12 > 16 * 1024 * 1024 || src.length !== w * h * channels || !(src.buffer instanceof ArrayBuffer)) {
      this.drop(slot);
      full();
      return;
    }
    const bits = new Uint32Array(src.buffer, src.byteOffset, src.length);
    const old = channels === 2 ? this.#grid : this.#score;
    if (!old) {
      full();
      if (channels === 2) this.#grid = bits.slice();
      else this.#score = bits.slice();
      return;
    }
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    const stride = w * channels;
    for (let row = 0, i = 0; row < h; row++, i += stride) {
      const end = i + stride;
      let first = i;
      while (first < end && bits[first] === old[first]) first++;
      if (first === end) continue;
      let last = end - 1;
      while (last > first && bits[last] === old[last]) last--;
      x0 = Math.min(x0, Math.floor((first - i) / channels));
      x1 = Math.max(x1, Math.floor((last - i) / channels));
      y0 = Math.min(y0, row); y1 = row;
      if ((x1 - x0 + 1) * (y1 - y0 + 1) * 2 > w * h) {
        full();
        old.set(bits);
        return;
      }
    }
    if (x1 < 0) return;
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, w);
    try {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1, format, gl.FLOAT, src, y0 * stride + x0 * channels);
    } finally {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    }
    // Only rows in this rectangle changed. Avoid copying the whole grid on a sparse edit.
    for (let y = y0; y <= y1; y++) {
      const offset = y * stride + x0 * channels;
      old.set(bits.subarray(offset, offset + (x1 - x0 + 1) * channels), offset);
    }
  }
}
