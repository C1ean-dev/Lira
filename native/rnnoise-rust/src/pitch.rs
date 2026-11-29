use crate::fft::FRAME_SIZE;

pub const PITCH_MIN_PERIOD: usize = 60;
pub const PITCH_MAX_PERIOD: usize = 768;
pub const PITCH_FRAME_SIZE: usize = 960;
pub const PITCH_BUF_SIZE: usize = PITCH_MAX_PERIOD + PITCH_FRAME_SIZE;

const SECOND_CHECK: [usize; 16] = [0, 0, 3, 2, 3, 2, 5, 2, 3, 2, 3, 2, 5, 2, 3, 2];

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod simd {
    use core::arch::wasm32::*;
    use core::ptr;

    #[inline]
    pub fn celt_inner_prod(x: &[f32], y: &[f32]) -> f32 {
        let n = x.len();
        let mut i = 0usize;
        let mut acc = f32x4_splat(0.0);
        unsafe {
            let xp = x.as_ptr();
            let yp = y.as_ptr();
            while i + 4 <= n {
                let vx = ptr::read_unaligned(xp.add(i) as *const v128);
                let vy = ptr::read_unaligned(yp.add(i) as *const v128);
                acc = f32x4_add(acc, f32x4_mul(vx, vy));
                i += 4;
            }
        }
        let mut sum = f32x4_extract_lane::<0>(acc)
            + f32x4_extract_lane::<1>(acc)
            + f32x4_extract_lane::<2>(acc)
            + f32x4_extract_lane::<3>(acc);
        while i < n {
            sum += x[i] * y[i];
            i += 1;
        }
        sum
    }

    #[inline]
    pub fn dual_inner_prod(x: &[f32], y01: &[f32], y02: &[f32]) -> (f32, f32) {
        let n = x.len();
        let mut i = 0usize;
        let mut acc1 = f32x4_splat(0.0);
        let mut acc2 = f32x4_splat(0.0);
        unsafe {
            let xp = x.as_ptr();
            let y1p = y01.as_ptr();
            let y2p = y02.as_ptr();
            while i + 4 <= n {
                let vx = ptr::read_unaligned(xp.add(i) as *const v128);
                let vy1 = ptr::read_unaligned(y1p.add(i) as *const v128);
                let vy2 = ptr::read_unaligned(y2p.add(i) as *const v128);
                acc1 = f32x4_add(acc1, f32x4_mul(vx, vy1));
                acc2 = f32x4_add(acc2, f32x4_mul(vx, vy2));
                i += 4;
            }
        }
        let mut xy1 = f32x4_extract_lane::<0>(acc1)
            + f32x4_extract_lane::<1>(acc1)
            + f32x4_extract_lane::<2>(acc1)
            + f32x4_extract_lane::<3>(acc1);
        let mut xy2 = f32x4_extract_lane::<0>(acc2)
            + f32x4_extract_lane::<1>(acc2)
            + f32x4_extract_lane::<2>(acc2)
            + f32x4_extract_lane::<3>(acc2);
        while i < n {
            xy1 += x[i] * y01[i];
            xy2 += x[i] * y02[i];
            i += 1;
        }
        (xy1, xy2)
    }

    #[inline]
    pub fn xcorr_kernel(x: &[f32], y: &[f32], sum: &mut [f32; 4], len: usize) {
        let mut acc = f32x4(sum[0], sum[1], sum[2], sum[3]);
        let mut j = 0usize;
        unsafe {
            let xp = x.as_ptr();
            let yp = y.as_ptr();
            while j + 4 <= len {
                let vy0 = ptr::read_unaligned(yp.add(j) as *const v128);
                let vy1 = ptr::read_unaligned(yp.add(j + 1) as *const v128);
                let vy2 = ptr::read_unaligned(yp.add(j + 2) as *const v128);
                let vy3 = ptr::read_unaligned(yp.add(j + 3) as *const v128);

                acc = f32x4_add(acc, f32x4_mul(f32x4_splat(*xp.add(j)), vy0));
                acc = f32x4_add(acc, f32x4_mul(f32x4_splat(*xp.add(j + 1)), vy1));
                acc = f32x4_add(acc, f32x4_mul(f32x4_splat(*xp.add(j + 2)), vy2));
                acc = f32x4_add(acc, f32x4_mul(f32x4_splat(*xp.add(j + 3)), vy3));
                j += 4;
            }
        }
        sum[0] = f32x4_extract_lane::<0>(acc);
        sum[1] = f32x4_extract_lane::<1>(acc);
        sum[2] = f32x4_extract_lane::<2>(acc);
        sum[3] = f32x4_extract_lane::<3>(acc);
        while j < len {
            let tmp = x[j];
            sum[0] += tmp * y[j];
            sum[1] += tmp * y[j + 1];
            sum[2] += tmp * y[j + 2];
            sum[3] += tmp * y[j + 3];
            j += 1;
        }
    }
}

#[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
mod scalar {
    #[inline]
    pub fn celt_inner_prod(x: &[f32], y: &[f32]) -> f32 {
        let mut xy = 0.0_f32;
        for i in 0..x.len() {
            xy += x[i] * y[i];
        }
        xy
    }

    #[inline]
    pub fn dual_inner_prod(x: &[f32], y01: &[f32], y02: &[f32]) -> (f32, f32) {
        let mut xy1 = 0.0_f32;
        let mut xy2 = 0.0_f32;
        for i in 0..x.len() {
            xy1 += x[i] * y01[i];
            xy2 += x[i] * y02[i];
        }
        (xy1, xy2)
    }

    #[inline]
    pub fn xcorr_kernel(x: &[f32], y: &[f32], sum: &mut [f32; 4], len: usize) {
        let mut j = 0usize;
        let mut y_0 = y[0];
        let mut y_1 = y[1];
        let mut y_2 = y[2];
        let mut y_3 = 0.0_f32;
        while j + 3 < len {
            let tmp0 = x[j];
            y_3 = y[j + 3];
            sum[0] += tmp0 * y_0;
            sum[1] += tmp0 * y_1;
            sum[2] += tmp0 * y_2;
            sum[3] += tmp0 * y_3;

            let tmp1 = x[j + 1];
            y_0 = y[j + 4];
            sum[0] += tmp1 * y_1;
            sum[1] += tmp1 * y_2;
            sum[2] += tmp1 * y_3;
            sum[3] += tmp1 * y_0;

            let tmp2 = x[j + 2];
            y_1 = y[j + 5];
            sum[0] += tmp2 * y_2;
            sum[1] += tmp2 * y_3;
            sum[2] += tmp2 * y_0;
            sum[3] += tmp2 * y_1;

            let tmp3 = x[j + 3];
            y_2 = y[j + 6];
            sum[0] += tmp3 * y_3;
            sum[1] += tmp3 * y_0;
            sum[2] += tmp3 * y_1;
            sum[3] += tmp3 * y_2;

            j += 4;
        }
        if j < len {
            let tmp = x[j];
            y_3 = y[j + 3];
            sum[0] += tmp * y_0;
            sum[1] += tmp * y_1;
            sum[2] += tmp * y_2;
            sum[3] += tmp * y_3;
            j += 1;
        }
        if j < len {
            let tmp = x[j];
            y_0 = y[j + 3];
            sum[0] += tmp * y_1;
            sum[1] += tmp * y_2;
            sum[2] += tmp * y_3;
            sum[3] += tmp * y_0;
            j += 1;
        }
        if j < len {
            let tmp = x[j];
            y_1 = y[j + 3];
            sum[0] += tmp * y_2;
            sum[1] += tmp * y_3;
            sum[2] += tmp * y_0;
            sum[3] += tmp * y_1;
        }
    }
}

#[inline]
pub fn celt_inner_prod(x: &[f32], y: &[f32]) -> f32 {
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    {
        simd::celt_inner_prod(x, y)
    }
    #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
    {
        scalar::celt_inner_prod(x, y)
    }
}

#[inline]
pub fn dual_inner_prod(x: &[f32], y01: &[f32], y02: &[f32]) -> (f32, f32) {
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    {
        simd::dual_inner_prod(x, y01, y02)
    }
    #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
    {
        scalar::dual_inner_prod(x, y01, y02)
    }
}

#[inline]
pub fn xcorr_kernel(x: &[f32], y: &[f32], sum: &mut [f32; 4], len: usize) {
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    {
        simd::xcorr_kernel(x, y, sum, len);
    }
    #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
    {
        scalar::xcorr_kernel(x, y, sum, len);
    }
}

pub fn rnn_pitch_xcorr(x: &[f32], y: &[f32], xcorr: &mut [f32], len: usize, max_pitch: usize) {
    let mut i = 0usize;
    while i + 3 < max_pitch {
        let mut sum = [0.0_f32; 4];
        xcorr_kernel(x, &y[i..], &mut sum, len);
        xcorr[i] = sum[0];
        xcorr[i + 1] = sum[1];
        xcorr[i + 2] = sum[2];
        xcorr[i + 3] = sum[3];
        i += 4;
    }
    while i < max_pitch {
        xcorr[i] = celt_inner_prod(&x[..len], &y[i..i + len]);
        i += 1;
    }
}

pub fn rnn_lpc(lpc: &mut [f32], ac: &[f32], p: usize) {
    lpc[..p].fill(0.0);
    if ac[0] != 0.0 {
        let mut error = ac[0];
        for i in 0..p {
            let mut rr = 0.0_f32;
            for j in 0..i {
                rr += lpc[j] * ac[i - j];
            }
            rr += ac[i + 1];
            let r = -rr / error;
            lpc[i] = r;
            for j in 0..((i + 1) >> 1) {
                let tmp1 = lpc[j];
                let tmp2 = lpc[i - 1 - j];
                lpc[j] = tmp1 + r * tmp2;
                lpc[i - 1 - j] = tmp2 + r * tmp1;
            }
            error -= (r * r) * error;
            if error < 0.001_f32 * ac[0] {
                break;
            }
        }
    }
}

pub fn rnn_autocorr(x: &[f32], ac: &mut [f32], lag: usize, n: usize) {
    let fast_n = n - lag;
    rnn_pitch_xcorr(x, x, ac, fast_n, lag + 1);
    for k in 0..=lag {
        let mut d = 0.0_f32;
        for i in (k + fast_n)..n {
            d += x[i] * x[i - k];
        }
        ac[k] += d;
    }
}

fn celt_fir5_inplace(x_lp: &mut [f32], num: &[f32; 5], n: usize, mem: &mut [f32; 5]) {
    let [num0, num1, num2, num3, num4] = *num;
    let [mut mem0, mut mem1, mut mem2, mut mem3, mut mem4] = *mem;
    for sample in x_lp.iter_mut().take(n) {
        let xi = *sample;
        let sum = xi + num0 * mem0 + num1 * mem1 + num2 * mem2 + num3 * mem3 + num4 * mem4;
        mem4 = mem3;
        mem3 = mem2;
        mem2 = mem1;
        mem1 = mem0;
        mem0 = xi;
        *sample = sum;
    }
    *mem = [mem0, mem1, mem2, mem3, mem4];
}

pub fn rnn_pitch_downsample(x: &[f32; PITCH_BUF_SIZE], x_lp: &mut [f32; PITCH_BUF_SIZE >> 1]) {
    let half_len = PITCH_BUF_SIZE >> 1;
    x_lp[0] = 0.5_f32 * (0.5_f32 * x[1] + x[0]);
    for i in 1..half_len {
        x_lp[i] = 0.5_f32 * (0.5_f32 * (x[2 * i - 1] + x[2 * i + 1]) + x[2 * i]);
    }

    let mut ac = [0.0_f32; 5];
    rnn_autocorr(x_lp, &mut ac, 4, half_len);

    ac[0] *= 1.0001_f32;
    for i in 1..=4 {
        let f = 0.008_f32 * (i as f32);
        ac[i] -= ac[i] * f * f;
    }

    let mut lpc = [0.0_f32; 4];
    rnn_lpc(&mut lpc, &ac, 4);

    let mut tmp = 1.0_f32;
    for coeff in &mut lpc {
        tmp *= 0.9_f32;
        *coeff *= tmp;
    }

    let c1 = 0.8_f32;
    let lpc2 = [
        lpc[0] + 0.8_f32,
        lpc[1] + c1 * lpc[0],
        lpc[2] + c1 * lpc[1],
        lpc[3] + c1 * lpc[2],
        c1 * lpc[3],
    ];
    let mut mem = [0.0_f32; 5];
    celt_fir5_inplace(x_lp, &lpc2, half_len, &mut mem);
}

fn find_best_pitch(xcorr: &[f32], y: &[f32], len: usize, max_pitch: usize) -> [usize; 2] {
    let mut syy = 1.0_f32;
    for j in 0..len {
        syy += y[j] * y[j];
    }

    let mut best_num = [-1.0_f32; 2];
    let mut best_den = [0.0_f32; 2];
    let mut best_pitch = [0usize, 1usize];

    for i in 0..max_pitch {
        if xcorr[i] > 0.0 {
            let xcorr16 = xcorr[i] * 1e-12_f32;
            let num = xcorr16 * xcorr16;
            if num * best_den[1] > best_num[1] * syy {
                if num * best_den[0] > best_num[0] * syy {
                    best_num[1] = best_num[0];
                    best_den[1] = best_den[0];
                    best_pitch[1] = best_pitch[0];
                    best_num[0] = num;
                    best_den[0] = syy;
                    best_pitch[0] = i;
                } else {
                    best_num[1] = num;
                    best_den[1] = syy;
                    best_pitch[1] = i;
                }
            }
        }
        syy += y[i + len] * y[i + len] - y[i] * y[i];
        if syy < 1.0 {
            syy = 1.0;
        }
    }

    best_pitch
}

pub fn rnn_pitch_search(
    x_lp: &[f32],
    y: &[f32],
    len: usize,
    max_pitch: usize,
) -> usize {
    let lag = len + max_pitch;
    let mut x_lp4 = [0.0_f32; PITCH_FRAME_SIZE >> 2];
    let mut y_lp4 = [0.0_f32; (PITCH_FRAME_SIZE + PITCH_MAX_PERIOD) >> 2];
    let mut xcorr = [0.0_f32; PITCH_MAX_PERIOD >> 1];

    for j in 0..(len >> 2) {
        x_lp4[j] = x_lp[2 * j];
    }
    for j in 0..(lag >> 2) {
        y_lp4[j] = y[2 * j];
    }

    rnn_pitch_xcorr(&x_lp4, &y_lp4, &mut xcorr, len >> 2, max_pitch >> 2);
    let mut best_pitch = find_best_pitch(&xcorr, &y_lp4, len >> 2, max_pitch >> 2);

    let half_len = len >> 1;
    let half_max_pitch = max_pitch >> 1;
    for i in 0..half_max_pitch {
        xcorr[i] = 0.0;
        if i.abs_diff(2 * best_pitch[0]) > 2 && i.abs_diff(2 * best_pitch[1]) > 2 {
            continue;
        }
        let sum = celt_inner_prod(&x_lp[..half_len], &y[i..i + half_len]);
        xcorr[i] = if sum > -1.0 { sum } else { -1.0 };
    }
    best_pitch = find_best_pitch(&xcorr, y, half_len, half_max_pitch);

    let offset: isize = if best_pitch[0] > 0 && best_pitch[0] < half_max_pitch - 1 {
        let a = xcorr[best_pitch[0] - 1];
        let b = xcorr[best_pitch[0]];
        let c = xcorr[best_pitch[0] + 1];
        if (c - a) > 0.7_f32 * (b - a) {
            1
        } else if (a - c) > 0.7_f32 * (b - c) {
            -1
        } else {
            0
        }
    } else {
        0
    };

    ((2 * best_pitch[0]) as isize - offset) as usize
}

#[inline]
fn compute_pitch_gain(xy: f32, xx: f32, yy: f32) -> f32 {
    xy / (1.0_f32 + xx * yy).sqrt()
}

pub fn rnn_remove_doubling(
    pitch_buf: &[f32; PITCH_BUF_SIZE >> 1],
    maxperiod_in: usize,
    minperiod_in: usize,
    n_in: usize,
    t0_in: &mut usize,
    prev_period_in: usize,
    prev_gain: f32,
) -> f32 {
    let minperiod0 = minperiod_in;
    let maxperiod = maxperiod_in / 2;
    let minperiod = minperiod_in / 2;
    *t0_in /= 2;
    let prev_period = prev_period_in / 2;
    let n = n_in / 2;
    let x_base = maxperiod;
    if *t0_in >= maxperiod {
        *t0_in = maxperiod - 1;
    }

    let t0 = *t0_in;
    let mut t = t0;
    let (xx, mut xy) = dual_inner_prod(
        &pitch_buf[x_base..x_base + n],
        &pitch_buf[x_base..x_base + n],
        &pitch_buf[x_base - t0..x_base - t0 + n],
    );

    let mut yy_lookup = [0.0_f32; PITCH_MAX_PERIOD + 1];
    yy_lookup[0] = xx;
    let mut yy = xx;
    for i in 1..=maxperiod {
        let xi = pitch_buf[x_base - i];
        let xni = pitch_buf[x_base + n - i];
        yy = yy + xi * xi - xni * xni;
        yy_lookup[i] = if yy > 0.0 { yy } else { 0.0 };
    }

    yy = yy_lookup[t0];
    let mut best_xy = xy;
    let mut best_yy = yy;
    let g0 = compute_pitch_gain(xy, xx, yy);
    let mut g = g0;

    for k in 2..=15 {
        let t1 = (2 * t0 + k) / (2 * k);
        if t1 < minperiod {
            break;
        }
        let t1b = if k == 2 {
            if t1 + t0 > maxperiod {
                t0
            } else {
                t0 + t1
            }
        } else {
            (2 * SECOND_CHECK[k] * t0 + k) / (2 * k)
        };

        let (xy1, xy2) = dual_inner_prod(
            &pitch_buf[x_base..x_base + n],
            &pitch_buf[x_base - t1..x_base - t1 + n],
            &pitch_buf[x_base - t1b..x_base - t1b + n],
        );
        xy = 0.5_f32 * (xy1 + xy2);
        yy = 0.5_f32 * (yy_lookup[t1] + yy_lookup[t1b]);
        let g1 = compute_pitch_gain(xy, xx, yy);

        let cont = if t1.abs_diff(prev_period) <= 1 {
            prev_gain
        } else if t1.abs_diff(prev_period) <= 2 && 5 * k * k < t0 {
            0.5_f32 * prev_gain
        } else {
            0.0_f32
        };

        let mut thresh = (0.7_f32 * g0 - cont).max(0.3_f32);
        if t1 < 3 * minperiod {
            thresh = (0.85_f32 * g0 - cont).max(0.4_f32);
        } else if t1 < 2 * minperiod {
            thresh = (0.9_f32 * g0 - cont).max(0.5_f32);
        }

        if g1 > thresh {
            best_xy = xy;
            best_yy = yy;
            t = t1;
            g = g1;
        }
    }

    best_xy = best_xy.max(0.0);
    let mut pg = if best_yy <= best_xy {
        1.0_f32
    } else {
        best_xy / (best_yy + 1.0_f32)
    };

    let mut xcorr = [0.0_f32; 3];
    for (k, slot) in xcorr.iter_mut().enumerate() {
        let lag = t + k - 1;
        *slot = celt_inner_prod(
            &pitch_buf[x_base..x_base + n],
            &pitch_buf[x_base - lag..x_base - lag + n],
        );
    }

    let offset: isize = if (xcorr[2] - xcorr[0]) > 0.7_f32 * (xcorr[1] - xcorr[0]) {
        1
    } else if (xcorr[0] - xcorr[2]) > 0.7_f32 * (xcorr[1] - xcorr[2]) {
        -1
    } else {
        0
    };

    if pg > g {
        pg = g;
    }

    let final_t0 = ((2 * t) as isize + offset).max(minperiod0 as isize) as usize;
    *t0_in = final_t0;
    let _ = FRAME_SIZE;
    pg
}
