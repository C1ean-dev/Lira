use crate::weights::{DenseFloatLayer, DenseInt8Layer, RNNoiseModel, SparseInt8Layer};

pub const CONV1_IN_SIZE: usize = 65;
pub const CONV1_OUT_SIZE: usize = 128;
pub const CONV1_STATE_SIZE: usize = CONV1_IN_SIZE * 2;

pub const CONV2_IN_SIZE: usize = 128;
pub const CONV2_STATE_SIZE: usize = CONV2_IN_SIZE * 2;

pub const GRU_SIZE: usize = 384;
pub const NB_BANDS: usize = 32;
pub const NB_FEATURES: usize = 2 * NB_BANDS + 1;

const MAX_NEURONS: usize = 384;

#[repr(C, align(16))]
struct AlignedBuf<const N: usize>([f32; N]);

#[repr(C, align(16))]
struct AlignedI8<const N: usize>([i8; N]);

pub struct RNNState {
    pub conv1_state: [f32; CONV1_STATE_SIZE],
    pub conv2_state: [f32; CONV2_STATE_SIZE],
    pub gru1_state: [f32; GRU_SIZE],
    pub gru2_state: [f32; GRU_SIZE],
    pub gru3_state: [f32; GRU_SIZE],
}

impl Default for RNNState {
    fn default() -> Self {
        Self {
            conv1_state: [0.0; CONV1_STATE_SIZE],
            conv2_state: [0.0; CONV2_STATE_SIZE],
            gru1_state: [0.0; GRU_SIZE],
            gru2_state: [0.0; GRU_SIZE],
            gru3_state: [0.0; GRU_SIZE],
        }
    }
}

#[inline(always)]
pub fn tanh_approx(x: f32) -> f32 {
    const N0: f32 = 952.52801514_f32;
    const N1: f32 = 96.39235687_f32;
    const N2: f32 = 0.60863042_f32;
    const D0: f32 = 952.72399902_f32;
    const D1: f32 = 413.36801147_f32;
    const D2: f32 = 11.88600922_f32;
    let xc = x.clamp(-50.0, 50.0);
    let x2 = xc * xc;
    let num = (N2 * x2 + N1) * x2 + N0;
    let den = (D2 * x2 + D1) * x2 + D0;
    (num * xc / den).clamp(-1.0, 1.0)
}

#[inline(always)]
pub fn sigmoid_approx(x: f32) -> f32 {
    0.5_f32 + 0.5_f32 * tanh_approx(0.5_f32 * x)
}

#[inline]
fn quantize_i8<const N: usize>(dst: &mut AlignedI8<N>, src: &[f32]) {
    for (d, &s) in dst.0[..src.len()].iter_mut().zip(src.iter()) {
        *d = (0.5_f32 + 127.0_f32 * s).floor().clamp(-128.0, 127.0) as i8;
    }
}

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod kernels {
    use core::arch::wasm32::*;
    use core::ptr;

    #[inline(always)]
    unsafe fn load_u(p: *const f32) -> v128 {
        ptr::read_unaligned(p as *const v128)
    }

    #[inline(always)]
    unsafe fn store_u(p: *mut f32, v: v128) {
        ptr::write_unaligned(p as *mut v128, v);
    }

    #[inline(always)]
    unsafe fn tanh_v128(x: v128) -> v128 {
        let n0 = f32x4_splat(952.52801514_f32);
        let n1 = f32x4_splat(96.39235687_f32);
        let n2 = f32x4_splat(0.60863042_f32);
        let d0 = f32x4_splat(952.72399902_f32);
        let d1 = f32x4_splat(413.36801147_f32);
        let d2 = f32x4_splat(11.88600922_f32);
        let cmin = f32x4_splat(-50.0_f32);
        let cmax = f32x4_splat(50.0_f32);
        let one = f32x4_splat(1.0_f32);
        let neg_one = f32x4_splat(-1.0_f32);

        let xc = f32x4_min(f32x4_max(x, cmin), cmax);
        let x2 = f32x4_mul(xc, xc);
        let num = f32x4_add(f32x4_mul(f32x4_add(f32x4_mul(n2, x2), n1), x2), n0);
        let den = f32x4_add(f32x4_mul(f32x4_add(f32x4_mul(d2, x2), d1), x2), d0);
        let y = f32x4_div(f32x4_mul(num, xc), den);
        f32x4_min(f32x4_max(y, neg_one), one)
    }

    pub fn vec_tanh_inplace(buf: &mut [f32]) {
        let mut i = 0usize;
        let ptr = buf.as_mut_ptr();
        unsafe {
            while i + 4 <= buf.len() {
                let v = load_u(ptr.add(i));
                store_u(ptr.add(i), tanh_v128(v));
                i += 4;
            }
        }
        while i < buf.len() {
            buf[i] = super::tanh_approx(buf[i]);
            i += 1;
        }
    }

    pub fn vec_sigmoid_inplace(buf: &mut [f32]) {
        let mut i = 0usize;
        let ptr = buf.as_mut_ptr();
        let half = f32x4_splat(0.5_f32);
        unsafe {
            while i + 4 <= buf.len() {
                let v = load_u(ptr.add(i));
                let t = tanh_v128(f32x4_mul(half, v));
                store_u(ptr.add(i), f32x4_add(half, f32x4_mul(half, t)));
                i += 4;
            }
        }
        while i < buf.len() {
            buf[i] = super::sigmoid_approx(buf[i]);
            i += 1;
        }
    }

    pub fn sgemv_with_bias(
        out: &mut [f32],
        weights: &[f32],
        bias: &[f32],
        rows: usize,
        cols: usize,
        x: &[f32],
    ) {
        if (rows & 7) == 0 {
            let mut i = 0usize;
            unsafe {
                let out_p = out.as_mut_ptr();
                let w_p = weights.as_ptr();
                let b_p = bias.as_ptr();
                while i < rows {
                    let mut acc0 = load_u(b_p.add(i));
                    let mut acc1 = load_u(b_p.add(i + 4));
                    for j in 0..cols {
                        let vx = f32x4_splat(x[j]);
                        let wj = w_p.add(j * rows + i);
                        let w0 = load_u(wj);
                        let w1 = load_u(wj.add(4));
                        acc0 = f32x4_add(acc0, f32x4_mul(w0, vx));
                        acc1 = f32x4_add(acc1, f32x4_mul(w1, vx));
                    }
                    store_u(out_p.add(i), acc0);
                    store_u(out_p.add(i + 4), acc1);
                    i += 8;
                }
            }
        } else if rows == 1 {
            let mut acc = f32x4_splat(0.0);
            let mut j = 0usize;
            unsafe {
                let wp = weights.as_ptr();
                let xp = x.as_ptr();
                while j + 4 <= cols {
                    let vw = load_u(wp.add(j));
                    let vx = load_u(xp.add(j));
                    acc = f32x4_add(acc, f32x4_mul(vw, vx));
                    j += 4;
                }
            }
            let mut sum = bias[0]
                + f32x4_extract_lane::<0>(acc)
                + f32x4_extract_lane::<1>(acc)
                + f32x4_extract_lane::<2>(acc)
                + f32x4_extract_lane::<3>(acc);
            while j < cols {
                sum += weights[j] * x[j];
                j += 1;
            }
            out[0] = sum;
        } else {
            for i in 0..rows {
                let mut sum = bias[i];
                for j in 0..cols {
                    sum += weights[j * rows + i] * x[j];
                }
                out[i] = sum;
            }
        }
    }

    pub fn cgemv8x4(
        out: &mut [f32],
        weights: &[i8],
        scale: &[f32],
        bias: &[f32],
        rows: usize,
        cols: usize,
        qx: &[i8],
    ) {
        let mut w_off = 0usize;
        unsafe {
            let out_p = out.as_mut_ptr();
            let w_p = weights.as_ptr();
            let s_p = scale.as_ptr();
            let b_p = bias.as_ptr();
            let x_p = qx.as_ptr();

            let mut i = 0usize;
            while i < rows {
                let mut acc01 = i32x4_splat(0);
                let mut acc23 = i32x4_splat(0);
                let mut acc45 = i32x4_splat(0);
                let mut acc67 = i32x4_splat(0);

                let mut j = 0usize;
                while j < cols {
                    let vx = i16x8_extend_low_i8x16(v128_load32_splat(x_p.add(j) as *const u32));
                    let wp = w_p.add(w_off);
                    let w_lo = v128_load(wp as *const v128);
                    let w_hi = v128_load(wp.add(16) as *const v128);

                    acc01 = i32x4_add(acc01, i32x4_dot_i16x8(i16x8_extend_low_i8x16(w_lo), vx));
                    acc23 = i32x4_add(acc23, i32x4_dot_i16x8(i16x8_extend_high_i8x16(w_lo), vx));
                    acc45 = i32x4_add(acc45, i32x4_dot_i16x8(i16x8_extend_low_i8x16(w_hi), vx));
                    acc67 = i32x4_add(acc67, i32x4_dot_i16x8(i16x8_extend_high_i8x16(w_hi), vx));

                    w_off += 32;
                    j += 4;
                }

                let ev03 = i32x4_shuffle::<0, 2, 4, 6>(acc01, acc23);
                let od03 = i32x4_shuffle::<1, 3, 5, 7>(acc01, acc23);
                let sum03 = f32x4_convert_i32x4(i32x4_add(ev03, od03));

                let ev47 = i32x4_shuffle::<0, 2, 4, 6>(acc45, acc67);
                let od47 = i32x4_shuffle::<1, 3, 5, 7>(acc45, acc67);
                let sum47 = f32x4_convert_i32x4(i32x4_add(ev47, od47));

                let sc03 = load_u(s_p.add(i));
                let sc47 = load_u(s_p.add(i + 4));
                let bi03 = load_u(b_p.add(i));
                let bi47 = load_u(b_p.add(i + 4));

                store_u(out_p.add(i), f32x4_add(f32x4_mul(sum03, sc03), bi03));
                store_u(out_p.add(i + 4), f32x4_add(f32x4_mul(sum47, sc47), bi47));
                i += 8;
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn sparse_cgemv8x4(
        out: &mut [f32],
        weights: &[i8],
        idx: &[u16],
        scale: &[f32],
        bias: &[f32],
        diag: Option<&[f32]>,
        rows: usize,
        cols: usize,
        qx: &[i8],
        xf: &[f32],
    ) {
        let mut idx_pos = 0usize;
        let mut w_off = 0usize;
        unsafe {
            let out_p = out.as_mut_ptr();
            let w_p = weights.as_ptr();
            let s_p = scale.as_ptr();
            let b_p = bias.as_ptr();
            let x_p = qx.as_ptr();

            let mut i = 0usize;
            while i < rows {
                let colblocks = *idx.get_unchecked(idx_pos) as usize;
                idx_pos += 1;

                let mut acc01 = i32x4_splat(0);
                let mut acc23 = i32x4_splat(0);
                let mut acc45 = i32x4_splat(0);
                let mut acc67 = i32x4_splat(0);

                for _ in 0..colblocks {
                    let pos = *idx.get_unchecked(idx_pos) as usize;
                    idx_pos += 1;

                    let vx = i16x8_extend_low_i8x16(v128_load32_splat(x_p.add(pos) as *const u32));
                    let wp = w_p.add(w_off);
                    let w_lo = v128_load(wp as *const v128);
                    let w_hi = v128_load(wp.add(16) as *const v128);

                    acc01 = i32x4_add(acc01, i32x4_dot_i16x8(i16x8_extend_low_i8x16(w_lo), vx));
                    acc23 = i32x4_add(acc23, i32x4_dot_i16x8(i16x8_extend_high_i8x16(w_lo), vx));
                    acc45 = i32x4_add(acc45, i32x4_dot_i16x8(i16x8_extend_low_i8x16(w_hi), vx));
                    acc67 = i32x4_add(acc67, i32x4_dot_i16x8(i16x8_extend_high_i8x16(w_hi), vx));

                    w_off += 32;
                }

                let ev03 = i32x4_shuffle::<0, 2, 4, 6>(acc01, acc23);
                let od03 = i32x4_shuffle::<1, 3, 5, 7>(acc01, acc23);
                let sum03 = f32x4_convert_i32x4(i32x4_add(ev03, od03));

                let ev47 = i32x4_shuffle::<0, 2, 4, 6>(acc45, acc67);
                let od47 = i32x4_shuffle::<1, 3, 5, 7>(acc45, acc67);
                let sum47 = f32x4_convert_i32x4(i32x4_add(ev47, od47));

                let sc03 = load_u(s_p.add(i));
                let sc47 = load_u(s_p.add(i + 4));
                let bi03 = load_u(b_p.add(i));
                let bi47 = load_u(b_p.add(i + 4));

                store_u(out_p.add(i), f32x4_add(f32x4_mul(sum03, sc03), bi03));
                store_u(out_p.add(i + 4), f32x4_add(f32x4_mul(sum47, sc47), bi47));
                i += 8;
            }
        }

        if let Some(d) = diag {
            let m = cols;
            let mut i = 0usize;
            unsafe {
                let out_p = out.as_mut_ptr();
                let dp = d.as_ptr();
                let xp = xf.as_ptr();
                while i + 4 <= m {
                    let vx = load_u(xp.add(i));
                    for g in 0..3 {
                        let off = g * m + i;
                        let vo = load_u(out_p.add(off));
                        let vd = load_u(dp.add(off));
                        store_u(out_p.add(off), f32x4_add(vo, f32x4_mul(vd, vx)));
                    }
                    i += 4;
                }
            }
            while i < m {
                let xi = xf[i];
                out[i] += d[i] * xi;
                out[i + m] += d[i + m] * xi;
                out[i + 2 * m] += d[i + 2 * m] * xi;
                i += 1;
            }
        }
    }
}

#[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
mod kernels {
    pub fn vec_tanh_inplace(buf: &mut [f32]) {
        for v in buf.iter_mut() {
            *v = super::tanh_approx(*v);
        }
    }

    pub fn vec_sigmoid_inplace(buf: &mut [f32]) {
        for v in buf.iter_mut() {
            *v = super::sigmoid_approx(*v);
        }
    }

    pub fn sgemv_with_bias(
        out: &mut [f32],
        weights: &[f32],
        bias: &[f32],
        rows: usize,
        cols: usize,
        x: &[f32],
    ) {
        out[..rows].copy_from_slice(&bias[..rows]);
        for j in 0..cols {
            let xj = x[j];
            let w = &weights[j * rows..(j + 1) * rows];
            for i in 0..rows {
                out[i] += w[i] * xj;
            }
        }
    }

    pub fn cgemv8x4(
        out: &mut [f32],
        weights: &[i8],
        scale: &[f32],
        bias: &[f32],
        rows: usize,
        cols: usize,
        qx: &[i8],
    ) {
        let mut w_off = 0usize;
        for i in (0..rows).step_by(8) {
            let mut acc = [0_i32; 8];
            for j in (0..cols).step_by(4) {
                let x0 = qx[j] as i32;
                let x1 = qx[j + 1] as i32;
                let x2 = qx[j + 2] as i32;
                let x3 = qx[j + 3] as i32;
                let w = &weights[w_off..w_off + 32];
                for r in 0..8 {
                    let b = r * 4;
                    acc[r] += w[b] as i32 * x0
                        + w[b + 1] as i32 * x1
                        + w[b + 2] as i32 * x2
                        + w[b + 3] as i32 * x3;
                }
                w_off += 32;
            }
            for r in 0..8 {
                out[i + r] = (acc[r] as f32) * scale[i + r] + bias[i + r];
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn sparse_cgemv8x4(
        out: &mut [f32],
        weights: &[i8],
        idx: &[u16],
        scale: &[f32],
        bias: &[f32],
        diag: Option<&[f32]>,
        rows: usize,
        cols: usize,
        qx: &[i8],
        xf: &[f32],
    ) {
        let mut idx_pos = 0usize;
        let mut w_off = 0usize;
        for i in (0..rows).step_by(8) {
            let colblocks = idx[idx_pos] as usize;
            idx_pos += 1;
            let mut acc = [0_i32; 8];
            for _ in 0..colblocks {
                let pos = idx[idx_pos] as usize;
                idx_pos += 1;
                let x0 = qx[pos] as i32;
                let x1 = qx[pos + 1] as i32;
                let x2 = qx[pos + 2] as i32;
                let x3 = qx[pos + 3] as i32;
                let w = &weights[w_off..w_off + 32];
                for r in 0..8 {
                    let b = r * 4;
                    acc[r] += w[b] as i32 * x0
                        + w[b + 1] as i32 * x1
                        + w[b + 2] as i32 * x2
                        + w[b + 3] as i32 * x3;
                }
                w_off += 32;
            }
            for r in 0..8 {
                out[i + r] = (acc[r] as f32) * scale[i + r] + bias[i + r];
            }
        }
        if let Some(d) = diag {
            let m = cols;
            for i in 0..m {
                let xi = xf[i];
                out[i] += d[i] * xi;
                out[i + m] += d[i + m] * xi;
                out[i + 2 * m] += d[i + 2 * m] * xi;
            }
        }
    }
}

fn compute_dense_float_tanh(
    layer: &DenseFloatLayer,
    output: &mut [f32],
    input: &[f32],
) {
    kernels::sgemv_with_bias(
        output,
        layer.weights,
        layer.bias,
        layer.nb_outputs,
        layer.nb_inputs,
        input,
    );
    kernels::vec_tanh_inplace(&mut output[..layer.nb_outputs]);
}

fn compute_dense_float_sigmoid(
    layer: &DenseFloatLayer,
    output: &mut [f32],
    input: &[f32],
) {
    kernels::sgemv_with_bias(
        output,
        layer.weights,
        layer.bias,
        layer.nb_outputs,
        layer.nb_inputs,
        input,
    );
    kernels::vec_sigmoid_inplace(&mut output[..layer.nb_outputs]);
}

fn compute_conv1_tanh(
    layer: &DenseFloatLayer,
    output: &mut [f32],
    mem: &mut [f32; CONV1_STATE_SIZE],
    input: &[f32; CONV1_IN_SIZE],
) {
    let mut tmp = AlignedBuf([0.0_f32; CONV1_IN_SIZE * 3]);
    tmp.0[..CONV1_STATE_SIZE].copy_from_slice(mem);
    tmp.0[CONV1_STATE_SIZE..].copy_from_slice(input);
    compute_dense_float_tanh(layer, output, &tmp.0);
    mem.copy_from_slice(&tmp.0[CONV1_IN_SIZE..]);
}

fn compute_conv2_tanh(
    layer: &DenseInt8Layer,
    output: &mut [f32],
    mem: &mut [f32; CONV2_STATE_SIZE],
    input: &[f32; CONV2_IN_SIZE],
) {
    let mut tmp = AlignedBuf([0.0_f32; CONV2_IN_SIZE * 3]);
    tmp.0[..CONV2_STATE_SIZE].copy_from_slice(mem);
    tmp.0[CONV2_STATE_SIZE..].copy_from_slice(input);
    let mut qx = AlignedI8([0_i8; CONV2_IN_SIZE * 3]);
    quantize_i8(&mut qx, &tmp.0);
    kernels::cgemv8x4(
        output,
        layer.weights,
        layer.scale,
        layer.bias,
        layer.nb_outputs,
        layer.nb_inputs,
        &qx.0,
    );
    kernels::vec_tanh_inplace(&mut output[..layer.nb_outputs]);
    mem.copy_from_slice(&tmp.0[CONV2_IN_SIZE..]);
}

fn compute_gru(
    input_weights: &SparseInt8Layer,
    recurrent_weights: &SparseInt8Layer,
    state: &mut [f32; GRU_SIZE],
    input: &[f32; GRU_SIZE],
) {
    const N: usize = GRU_SIZE;
    let mut zrh = AlignedBuf([0.0_f32; 3 * N]);
    let mut recur = AlignedBuf([0.0_f32; 3 * N]);
    let mut qx = AlignedI8([0_i8; N]);

    quantize_i8(&mut qx, input);
    kernels::sparse_cgemv8x4(
        &mut zrh.0,
        input_weights.weights,
        input_weights.idx,
        input_weights.scale,
        input_weights.bias,
        input_weights.diag,
        input_weights.nb_outputs,
        input_weights.nb_inputs,
        &qx.0,
        input,
    );

    quantize_i8(&mut qx, state);
    kernels::sparse_cgemv8x4(
        &mut recur.0,
        recurrent_weights.weights,
        recurrent_weights.idx,
        recurrent_weights.scale,
        recurrent_weights.bias,
        recurrent_weights.diag,
        recurrent_weights.nb_outputs,
        recurrent_weights.nb_inputs,
        &qx.0,
        state,
    );

    for i in 0..(2 * N) {
        zrh.0[i] += recur.0[i];
    }
    kernels::vec_sigmoid_inplace(&mut zrh.0[..2 * N]);

    for i in 0..N {
        zrh.0[2 * N + i] += recur.0[2 * N + i] * zrh.0[N + i];
    }
    kernels::vec_tanh_inplace(&mut zrh.0[2 * N..3 * N]);

    for i in 0..N {
        let z = zrh.0[i];
        let h = zrh.0[2 * N + i];
        state[i] = z * state[i] + (1.0_f32 - z) * h;
    }
}

pub fn compute_rnn(
    model: &RNNoiseModel,
    rnn: &mut RNNState,
    gains: &mut [f32; NB_BANDS],
    vad: &mut f32,
    input: &[f32; NB_FEATURES],
) {
    let mut tmp = AlignedBuf([0.0_f32; CONV1_OUT_SIZE]);
    let mut tmp2 = AlignedBuf([0.0_f32; MAX_NEURONS]);

    compute_conv1_tanh(&model.conv1, &mut tmp.0, &mut rnn.conv1_state, input);
    compute_conv2_tanh(&model.conv2, &mut tmp2.0, &mut rnn.conv2_state, &tmp.0);

    compute_gru(
        &model.gru1_input,
        &model.gru1_recurrent,
        &mut rnn.gru1_state,
        &tmp2.0,
    );
    compute_gru(
        &model.gru2_input,
        &model.gru2_recurrent,
        &mut rnn.gru2_state,
        &rnn.gru1_state,
    );
    compute_gru(
        &model.gru3_input,
        &model.gru3_recurrent,
        &mut rnn.gru3_state,
        &rnn.gru2_state,
    );

    compute_dense_float_sigmoid(&model.dense_out, gains, &rnn.gru3_state);
    let mut vad_out = [0.0_f32; 1];
    compute_dense_float_sigmoid(&model.vad_dense, &mut vad_out, &rnn.gru3_state);
    *vad = vad_out[0];
}
