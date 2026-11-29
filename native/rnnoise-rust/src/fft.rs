use crate::tables::{FFT_BITREV, FFT_TWIDDLES};

pub const FRAME_SIZE: usize = 480;
pub const WINDOW_SIZE: usize = 960;
pub const FREQ_SIZE: usize = FRAME_SIZE + 1;
const FFT_SCALE: f32 = 0.001_041_666_7_f32;

#[derive(Copy, Clone, Default, Debug)]
#[repr(C)]
pub struct Cpx {
    pub r: f32,
    pub i: f32,
}

#[inline(always)]
fn c_mul(a: Cpx, tw: (f32, f32)) -> Cpx {
    Cpx {
        r: a.r * tw.0 - a.i * tw.1,
        i: a.r * tw.1 + a.i * tw.0,
    }
}

fn kf_bfly4_m1(fout: &mut [Cpx; WINDOW_SIZE], n: usize) {
    for i in 0..n {
        let base = i * 4;
        let f0 = fout[base];
        let f1 = fout[base + 1];
        let f2 = fout[base + 2];
        let f3 = fout[base + 3];

        let scratch0_r = f0.r - f2.r;
        let scratch0_i = f0.i - f2.i;
        let sum02_r = f0.r + f2.r;
        let sum02_i = f0.i + f2.i;

        let scratch1_add_r = f1.r + f3.r;
        let scratch1_add_i = f1.i + f3.i;
        let scratch1_sub_r = f1.r - f3.r;
        let scratch1_sub_i = f1.i - f3.i;

        fout[base] = Cpx {
            r: sum02_r + scratch1_add_r,
            i: sum02_i + scratch1_add_i,
        };
        fout[base + 2] = Cpx {
            r: sum02_r - scratch1_add_r,
            i: sum02_i - scratch1_add_i,
        };
        fout[base + 1] = Cpx {
            r: scratch0_r + scratch1_sub_i,
            i: scratch0_i - scratch1_sub_r,
        };
        fout[base + 3] = Cpx {
            r: scratch0_r - scratch1_sub_i,
            i: scratch0_i + scratch1_sub_r,
        };
    }
}

fn kf_bfly4(fout: &mut [Cpx; WINDOW_SIZE], fstride: usize, m: usize, n: usize, mm: usize) {
    let m2 = 2 * m;
    let m3 = 3 * m;
    for i in 0..n {
        let beg = i * mm;
        let mut tw1 = 0usize;
        let mut tw2 = 0usize;
        let mut tw3 = 0usize;
        for j in 0..m {
            let p = beg + j;
            let f0 = fout[p];
            let s0 = c_mul(fout[p + m], FFT_TWIDDLES[tw1]);
            let s1 = c_mul(fout[p + m2], FFT_TWIDDLES[tw2]);
            let s2 = c_mul(fout[p + m3], FFT_TWIDDLES[tw3]);

            let s5_r = f0.r - s1.r;
            let s5_i = f0.i - s1.i;
            let f0_add_r = f0.r + s1.r;
            let f0_add_i = f0.i + s1.i;

            let s3_r = s0.r + s2.r;
            let s3_i = s0.i + s2.i;
            let s4_r = s0.r - s2.r;
            let s4_i = s0.i - s2.i;

            fout[p + m2] = Cpx {
                r: f0_add_r - s3_r,
                i: f0_add_i - s3_i,
            };
            fout[p] = Cpx {
                r: f0_add_r + s3_r,
                i: f0_add_i + s3_i,
            };
            fout[p + m] = Cpx {
                r: s5_r + s4_i,
                i: s5_i - s4_r,
            };
            fout[p + m3] = Cpx {
                r: s5_r - s4_i,
                i: s5_i + s4_r,
            };

            tw1 += fstride;
            tw2 += fstride * 2;
            tw3 += fstride * 3;
        }
    }
}

fn kf_bfly3(fout: &mut [Cpx; WINDOW_SIZE], fstride: usize, m: usize, n: usize, mm: usize) {
    let m2 = 2 * m;
    let epi3_i = FFT_TWIDDLES[fstride * m].1;
    for i in 0..n {
        let beg = i * mm;
        let mut tw1 = 0usize;
        let mut tw2 = 0usize;
        for j in 0..m {
            let p = beg + j;
            let f0 = fout[p];
            let s1 = c_mul(fout[p + m], FFT_TWIDDLES[tw1]);
            let s2 = c_mul(fout[p + m2], FFT_TWIDDLES[tw2]);

            let s3_r = s1.r + s2.r;
            let s3_i = s1.i + s2.i;
            let s0_r = (s1.r - s2.r) * epi3_i;
            let s0_i = (s1.i - s2.i) * epi3_i;

            tw1 += fstride;
            tw2 += fstride * 2;

            let fm_r = f0.r - 0.5_f32 * s3_r;
            let fm_i = f0.i - 0.5_f32 * s3_i;

            fout[p] = Cpx {
                r: f0.r + s3_r,
                i: f0.i + s3_i,
            };
            fout[p + m2] = Cpx {
                r: fm_r + s0_i,
                i: fm_i - s0_r,
            };
            fout[p + m] = Cpx {
                r: fm_r - s0_i,
                i: fm_i + s0_r,
            };
        }
    }
}

fn kf_bfly5(fout: &mut [Cpx; WINDOW_SIZE], fstride: usize, m: usize, n: usize, mm: usize) {
    let ya = FFT_TWIDDLES[fstride * m];
    let yb = FFT_TWIDDLES[fstride * 2 * m];

    for i in 0..n {
        let beg = i * mm;
        for u in 0..m {
            let p0 = beg + u;
            let p1 = p0 + m;
            let p2 = p0 + 2 * m;
            let p3 = p0 + 3 * m;
            let p4 = p0 + 4 * m;

            let s0 = fout[p0];
            let s1 = c_mul(fout[p1], FFT_TWIDDLES[u * fstride]);
            let s2 = c_mul(fout[p2], FFT_TWIDDLES[2 * u * fstride]);
            let s3 = c_mul(fout[p3], FFT_TWIDDLES[3 * u * fstride]);
            let s4 = c_mul(fout[p4], FFT_TWIDDLES[4 * u * fstride]);

            let s7_r = s1.r + s4.r;
            let s7_i = s1.i + s4.i;
            let s10_r = s1.r - s4.r;
            let s10_i = s1.i - s4.i;
            let s8_r = s2.r + s3.r;
            let s8_i = s2.i + s3.i;
            let s9_r = s2.r - s3.r;
            let s9_i = s2.i - s3.i;

            fout[p0] = Cpx {
                r: s0.r + s7_r + s8_r,
                i: s0.i + s7_i + s8_i,
            };

            let s5_r = s0.r + s7_r * ya.0 + s8_r * yb.0;
            let s5_i = s0.i + s7_i * ya.0 + s8_i * yb.0;

            let s6_r = s10_i * ya.1 + s9_i * yb.1;
            let s6_i = -(s10_r * ya.1 + s9_r * yb.1);

            fout[p1] = Cpx {
                r: s5_r - s6_r,
                i: s5_i - s6_i,
            };
            fout[p4] = Cpx {
                r: s5_r + s6_r,
                i: s5_i + s6_i,
            };

            let s11_r = s0.r + s7_r * yb.0 + s8_r * ya.0;
            let s11_i = s0.i + s7_i * yb.0 + s8_i * ya.0;
            let s12_r = s9_i * ya.1 - s10_i * yb.1;
            let s12_i = s10_r * yb.1 - s9_r * ya.1;

            fout[p2] = Cpx {
                r: s11_r + s12_r,
                i: s11_i + s12_i,
            };
            fout[p3] = Cpx {
                r: s11_r - s12_r,
                i: s11_i - s12_i,
            };
        }
    }
}

/// 960-point scaled complex FFT matching `rnn_fft(&rnn_kfft, fin, fout, 0)` in upstream RNNoise 0.2.
/// Factor decomposition for N=960: [(5,192), (3,64), (4,16), (4,4), (4,1)].
pub fn rnn_fft(fin: &[Cpx; WINDOW_SIZE], fout: &mut [Cpx; WINDOW_SIZE]) {
    for i in 0..WINDOW_SIZE {
        let x = fin[i];
        let dst = FFT_BITREV[i] as usize;
        fout[dst] = Cpx {
            r: FFT_SCALE * x.r,
            i: FFT_SCALE * x.i,
        };
    }

    // Reverse stages matching kiss_fft.c: factors = [5,192, 3,64, 4,16, 4,4, 4,1]
    kf_bfly4_m1(fout, 240);
    kf_bfly4(fout, 60, 4, 60, 16);
    kf_bfly4(fout, 15, 16, 15, 64);
    kf_bfly3(fout, 5, 64, 5, 192);
    kf_bfly5(fout, 1, 192, 1, 960);
}

pub fn forward_transform(out: &mut [Cpx; FREQ_SIZE], inp: &[f32; WINDOW_SIZE]) {
    let mut x = [Cpx::default(); WINDOW_SIZE];
    let mut y = [Cpx::default(); WINDOW_SIZE];
    for i in 0..WINDOW_SIZE {
        x[i].r = inp[i];
        x[i].i = 0.0;
    }
    rnn_fft(&x, &mut y);
    out.copy_from_slice(&y[..FREQ_SIZE]);
}

pub fn inverse_transform(out: &mut [f32; WINDOW_SIZE], inp: &[Cpx; FREQ_SIZE]) {
    let mut x = [Cpx::default(); WINDOW_SIZE];
    let mut y = [Cpx::default(); WINDOW_SIZE];
    x[..FREQ_SIZE].copy_from_slice(inp);
    for i in FREQ_SIZE..WINDOW_SIZE {
        let sym = x[WINDOW_SIZE - i];
        x[i] = Cpx {
            r: sym.r,
            i: -sym.i,
        };
    }
    rnn_fft(&x, &mut y);
    let scale = WINDOW_SIZE as f32;
    out[0] = scale * y[0].r;
    for i in 1..WINDOW_SIZE {
        out[i] = scale * y[WINDOW_SIZE - i].r;
    }
}
