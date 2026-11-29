use crate::fft::{forward_transform, inverse_transform, Cpx, FRAME_SIZE, FREQ_SIZE, WINDOW_SIZE};
use crate::nnet::{compute_rnn, RNNState, NB_BANDS, NB_FEATURES};
use crate::pitch::{
    rnn_pitch_downsample, rnn_pitch_search, rnn_remove_doubling, PITCH_BUF_SIZE, PITCH_FRAME_SIZE,
    PITCH_MAX_PERIOD, PITCH_MIN_PERIOD,
};
use crate::tables::{DCT_TABLE, EBAND_20MS, HALF_WINDOW};
use crate::weights::{default_model, RNNoiseModel};

const DCT_SCALE: f32 = 0.30151134457776363_f32; // sqrt(2.0 / 22.0) verbatim from upstream denoise.c
// One frame of analysis overlap and one frame of spectral lookahead.
pub const PROCESSING_DELAY: usize = 2 * FRAME_SIZE;

pub struct DenoiseState {
    model: &'static RNNoiseModel,
    analysis_mem: [f32; FRAME_SIZE],
    synthesis_mem: [f32; FRAME_SIZE],
    pitch_buf: [f32; PITCH_BUF_SIZE],
    last_gain: f32,
    last_period: usize,
    mem_hp_x: [f32; 2],
    lastg: [f32; NB_BANDS],
    rnn: RNNState,
    delayed_x: [Cpx; FREQ_SIZE],
    delayed_p: [Cpx; FREQ_SIZE],
    delayed_ex: [f32; NB_BANDS],
    delayed_ep: [f32; NB_BANDS],
    delayed_exp: [f32; NB_BANDS],
}

impl DenoiseState {
    pub fn new() -> Box<Self> {
        Box::new(Self::initial(default_model()))
    }

    pub(crate) fn reset(&mut self) {
        *self = Self::initial(self.model);
    }

    fn initial(model: &'static RNNoiseModel) -> Self {
        Self {
            model,
            analysis_mem: [0.0; FRAME_SIZE],
            synthesis_mem: [0.0; FRAME_SIZE],
            pitch_buf: [0.0; PITCH_BUF_SIZE],
            last_gain: 0.0,
            last_period: 0,
            mem_hp_x: [0.0; 2],
            lastg: [0.0; NB_BANDS],
            rnn: RNNState::default(),
            delayed_x: [Cpx::default(); FREQ_SIZE],
            delayed_p: [Cpx::default(); FREQ_SIZE],
            delayed_ex: [0.0; NB_BANDS],
            delayed_ep: [0.0; NB_BANDS],
            delayed_exp: [0.0; NB_BANDS],
        }
    }

    pub fn process_frame(&mut self, out: &mut [f32], inp: &[f32]) -> f32 {
        assert_eq!(out.len(), FRAME_SIZE);
        assert_eq!(inp.len(), FRAME_SIZE);

        const A_HP: [f32; 2] = [-1.99599_f32, 0.99600_f32];
        const B_HP: [f32; 2] = [-2.0_f32, 1.0_f32];

        let mut x = [0.0_f32; FRAME_SIZE];
        rnn_biquad(&mut x, &mut self.mem_hp_x, inp, &B_HP, &A_HP);

        let mut x_spec = [Cpx::default(); FREQ_SIZE];
        let mut p_spec = [Cpx::default(); FREQ_SIZE];
        let mut ex = [0.0_f32; NB_BANDS];
        let mut ep = [0.0_f32; NB_BANDS];
        let mut exp = [0.0_f32; NB_BANDS];
        let mut features = [0.0_f32; NB_FEATURES];

        let silence = self.compute_frame_features(
            &mut x_spec,
            &mut p_spec,
            &mut ex,
            &mut ep,
            &mut exp,
            &mut features,
            &x,
        );

        let mut vad_prob = 0.0_f32;
        if !silence {
            let mut g = [0.0_f32; NB_BANDS];
            compute_rnn(self.model, &mut self.rnn, &mut g, &mut vad_prob, &features);
            rnn_pitch_filter(
                &mut self.delayed_x,
                &self.delayed_p,
                &self.delayed_ex,
                &self.delayed_ep,
                &self.delayed_exp,
                &g,
            );
            for i in 0..NB_BANDS {
                g[i] = g[i].max(0.6_f32 * self.lastg[i]);
                self.lastg[i] = g[i];
            }
            let mut gf = [0.0_f32; FREQ_SIZE];
            interp_band_gain(&mut gf, &g);
            for i in 0..FREQ_SIZE {
                self.delayed_x[i].r *= gf[i];
                self.delayed_x[i].i *= gf[i];
            }
        }

        self.frame_synthesis(out, &self.delayed_x.clone());

        self.delayed_x = x_spec;
        self.delayed_p = p_spec;
        self.delayed_ex = ex;
        self.delayed_ep = ep;
        self.delayed_exp = exp;
        vad_prob
    }

    fn frame_analysis(&mut self, x_spec: &mut [Cpx; FREQ_SIZE], ex: &mut [f32; NB_BANDS], inp: &[f32; FRAME_SIZE]) {
        let mut x = [0.0_f32; WINDOW_SIZE];
        x[..FRAME_SIZE].copy_from_slice(&self.analysis_mem);
        x[FRAME_SIZE..].copy_from_slice(inp);
        self.analysis_mem.copy_from_slice(inp);
        apply_window(&mut x);
        forward_transform(x_spec, &x);
        compute_band_energy(ex, x_spec);
    }

    #[allow(clippy::too_many_arguments)]
    fn compute_frame_features(
        &mut self,
        x_spec: &mut [Cpx; FREQ_SIZE],
        p_spec: &mut [Cpx; FREQ_SIZE],
        ex: &mut [f32; NB_BANDS],
        ep: &mut [f32; NB_BANDS],
        exp: &mut [f32; NB_BANDS],
        features: &mut [f32; NB_FEATURES],
        inp: &[f32; FRAME_SIZE],
    ) -> bool {
        self.frame_analysis(x_spec, ex, inp);

        self.pitch_buf.copy_within(FRAME_SIZE..PITCH_BUF_SIZE, 0);
        self.pitch_buf[PITCH_BUF_SIZE - FRAME_SIZE..].copy_from_slice(inp);

        let mut pitch_down = [0.0_f32; PITCH_BUF_SIZE >> 1];
        rnn_pitch_downsample(&self.pitch_buf, &mut pitch_down);

        let mut pitch_index = rnn_pitch_search(
            &pitch_down[(PITCH_MAX_PERIOD >> 1)..],
            &pitch_down,
            PITCH_FRAME_SIZE,
            PITCH_MAX_PERIOD - 3 * PITCH_MIN_PERIOD,
        );
        pitch_index = PITCH_MAX_PERIOD - pitch_index;

        let gain = rnn_remove_doubling(
            &pitch_down,
            PITCH_MAX_PERIOD,
            PITCH_MIN_PERIOD,
            PITCH_FRAME_SIZE,
            &mut pitch_index,
            self.last_period,
            self.last_gain,
        );
        self.last_period = pitch_index;
        self.last_gain = gain;

        let mut p = [0.0_f32; WINDOW_SIZE];
        let p_start = PITCH_BUF_SIZE - WINDOW_SIZE - pitch_index;
        p.copy_from_slice(&self.pitch_buf[p_start..p_start + WINDOW_SIZE]);
        apply_window(&mut p);
        forward_transform(p_spec, &p);
        compute_band_energy(ep, p_spec);
        compute_band_corr(exp, x_spec, p_spec);
        for i in 0..NB_BANDS {
            exp[i] /= (0.001_f32 + ex[i] * ep[i]).sqrt();
        }
        dct(&mut features[NB_BANDS..2 * NB_BANDS], exp);
        features[2 * NB_BANDS] = 0.01_f32 * ((pitch_index as f32) - 300.0_f32);

        let mut log_max = -2.0_f32;
        let mut follow = -2.0_f32;
        let mut e = 0.0_f32;
        let mut ly = [0.0_f32; NB_BANDS];
        for i in 0..NB_BANDS {
            let mut val = (1e-2_f32 + ex[i]).log10();
            val = val.max(follow - 1.5_f32).max(log_max - 7.0_f32);
            log_max = log_max.max(val);
            follow = (follow - 1.5_f32).max(val);
            ly[i] = val;
            e += ex[i];
        }

        if e < 0.04_f32 {
            features.fill(0.0);
            return true;
        }

        dct(&mut features[..NB_BANDS], &ly);
        features[0] -= 12.0_f32;
        features[1] -= 4.0_f32;
        false
    }

    fn frame_synthesis(&mut self, out: &mut [f32], y: &[Cpx; FREQ_SIZE]) {
        let mut x = [0.0_f32; WINDOW_SIZE];
        inverse_transform(&mut x, y);
        apply_window(&mut x);
        for i in 0..FRAME_SIZE {
            out[i] = x[i] + self.synthesis_mem[i];
        }
        self.synthesis_mem.copy_from_slice(&x[FRAME_SIZE..]);
    }
}

pub fn rnn_biquad(y: &mut [f32], mem: &mut [f32; 2], x: &[f32], b: &[f32; 2], a: &[f32; 2]) {
    for i in 0..x.len() {
        let xi = if x[i].is_finite() { x[i] } else { 0.0 };
        let yi = xi + mem[0];
        mem[0] = (mem[1] as f64 + (b[0] as f64 * xi as f64 - a[0] as f64 * yi as f64)) as f32;
        mem[1] = (b[1] as f64 * xi as f64 - a[1] as f64 * yi as f64) as f32;
        y[i] = yi;
    }
}

fn apply_window(x: &mut [f32; WINDOW_SIZE]) {
    for i in 0..FRAME_SIZE {
        let w = HALF_WINDOW[i];
        x[i] *= w;
        x[WINDOW_SIZE - 1 - i] *= w;
    }
}

fn compute_band_energy(band_e: &mut [f32; NB_BANDS], x: &[Cpx; FREQ_SIZE]) {
    let mut sum = [0.0_f32; NB_BANDS + 2];
    for i in 0..=NB_BANDS {
        let band_size = EBAND_20MS[i + 1] - EBAND_20MS[i];
        for j in 0..band_size {
            let frac = (j as f32) / (band_size as f32);
            let bin = x[EBAND_20MS[i] + j];
            let tmp = bin.r * bin.r + bin.i * bin.i;
            sum[i] += (1.0_f32 - frac) * tmp;
            sum[i + 1] += frac * tmp;
        }
    }
    sum[1] = (sum[0] + sum[1]) * (2.0_f32 / 3.0_f32);
    sum[NB_BANDS] = (sum[NB_BANDS] + sum[NB_BANDS + 1]) * (2.0_f32 / 3.0_f32);
    band_e.copy_from_slice(&sum[1..=NB_BANDS]);
}

fn compute_band_corr(band_e: &mut [f32; NB_BANDS], x: &[Cpx; FREQ_SIZE], p: &[Cpx; FREQ_SIZE]) {
    let mut sum = [0.0_f32; NB_BANDS + 2];
    for i in 0..=NB_BANDS {
        let band_size = EBAND_20MS[i + 1] - EBAND_20MS[i];
        for j in 0..band_size {
            let frac = (j as f32) / (band_size as f32);
            let bx = x[EBAND_20MS[i] + j];
            let bp = p[EBAND_20MS[i] + j];
            let tmp = bx.r * bp.r + bx.i * bp.i;
            sum[i] += (1.0_f32 - frac) * tmp;
            sum[i + 1] += frac * tmp;
        }
    }
    sum[1] = (sum[0] + sum[1]) * (2.0_f32 / 3.0_f32);
    sum[NB_BANDS] = (sum[NB_BANDS] + sum[NB_BANDS + 1]) * (2.0_f32 / 3.0_f32);
    band_e.copy_from_slice(&sum[1..=NB_BANDS]);
}

fn interp_band_gain(g: &mut [f32; FREQ_SIZE], band_e: &[f32; NB_BANDS]) {
    g.fill(0.0);
    for i in 1..NB_BANDS {
        let band_size = EBAND_20MS[i + 1] - EBAND_20MS[i];
        for j in 0..band_size {
            let frac = (j as f32) / (band_size as f32);
            g[EBAND_20MS[i] + j] = (1.0_f32 - frac) * band_e[i - 1] + frac * band_e[i];
        }
    }
    for j in 0..EBAND_20MS[1] {
        g[j] = band_e[0];
    }
    for j in EBAND_20MS[NB_BANDS]..EBAND_20MS[NB_BANDS + 1] {
        g[j] = band_e[NB_BANDS - 1];
    }
}

fn dct(out: &mut [f32], inp: &[f32]) {
    for i in 0..NB_BANDS {
        let mut sum = 0.0_f32;
        for j in 0..NB_BANDS {
            sum += inp[j] * DCT_TABLE[j * NB_BANDS + i];
        }
        out[i] = sum * DCT_SCALE;
    }
}

fn rnn_pitch_filter(
    x: &mut [Cpx; FREQ_SIZE],
    p: &[Cpx; FREQ_SIZE],
    ex: &[f32; NB_BANDS],
    ep: &[f32; NB_BANDS],
    exp: &[f32; NB_BANDS],
    g: &[f32; NB_BANDS],
) {
    let mut r = [0.0_f32; NB_BANDS];
    for i in 0..NB_BANDS {
        let mut ri = if exp[i] > g[i] {
            1.0_f32
        } else {
            let exp2 = exp[i] * exp[i];
            let g2 = g[i] * g[i];
            exp2 * (1.0_f32 - g2) / (0.001_f32 + g2 * (1.0_f32 - exp2))
        };
        ri = ri.clamp(0.0_f32, 1.0_f32).sqrt();
        ri *= (ex[i] / (1e-8_f32 + ep[i])).sqrt();
        r[i] = ri;
    }

    let mut rf = [0.0_f32; FREQ_SIZE];
    interp_band_gain(&mut rf, &r);
    for i in 0..FREQ_SIZE {
        x[i].r += rf[i] * p[i].r;
        x[i].i += rf[i] * p[i].i;
    }

    let mut new_e = [0.0_f32; NB_BANDS];
    compute_band_energy(&mut new_e, x);
    let mut norm = [0.0_f32; NB_BANDS];
    for i in 0..NB_BANDS {
        norm[i] = (ex[i] / (1e-8_f32 + new_e[i])).sqrt();
    }
    let mut normf = [0.0_f32; FREQ_SIZE];
    interp_band_gain(&mut normf, &norm);
    for i in 0..FREQ_SIZE {
        x[i].r *= normf[i];
        x[i].i *= normf[i];
    }
}
