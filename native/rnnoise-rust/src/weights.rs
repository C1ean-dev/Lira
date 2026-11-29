use core::slice;
use std::sync::OnceLock;

pub const WEIGHTS_LEN: usize = 1_312_608;
const EXPECTED_MAGIC: &[u8; 4] = b"RN02";
const EXPECTED_VERSION: u32 = 1;
const EXPECTED_MODEL_ID: u32 = 0x00B5_0C45;

#[repr(C, align(16))]
struct AlignedWeights([u8; WEIGHTS_LEN]);

static RAW_WEIGHTS: AlignedWeights =
    AlignedWeights(*include_bytes!("../assets/rnnoise_02_weights.bin"));

#[derive(Debug)]
pub struct DenseFloatLayer {
    pub weights: &'static [f32],
    pub bias: &'static [f32],
    pub nb_inputs: usize,
    pub nb_outputs: usize,
}

#[derive(Debug)]
pub struct DenseInt8Layer {
    pub weights: &'static [i8],
    pub scale: &'static [f32],
    pub bias: &'static [f32],
    pub nb_inputs: usize,
    pub nb_outputs: usize,
}

#[derive(Debug)]
pub struct SparseInt8Layer {
    pub weights: &'static [i8],
    pub idx: &'static [u16],
    pub scale: &'static [f32],
    pub bias: &'static [f32],
    pub diag: Option<&'static [f32]>,
    pub nb_inputs: usize,
    pub nb_outputs: usize,
}

#[derive(Debug)]
pub struct RNNoiseModel {
    pub conv1: DenseFloatLayer,
    pub conv2: DenseInt8Layer,
    pub gru1_input: SparseInt8Layer,
    pub gru1_recurrent: SparseInt8Layer,
    pub gru2_input: SparseInt8Layer,
    pub gru2_recurrent: SparseInt8Layer,
    pub gru3_input: SparseInt8Layer,
    pub gru3_recurrent: SparseInt8Layer,
    pub dense_out: DenseFloatLayer,
    pub vad_dense: DenseFloatLayer,
}

struct Cursor {
    bytes: &'static [u8],
    pos: usize,
}

impl Cursor {
    fn new(bytes: &'static [u8]) -> Self {
        Self { bytes, pos: 0 }
    }

    fn align16(&mut self) {
        let rem = self.pos & 15;
        if rem != 0 {
            self.pos += 16 - rem;
        }
    }

    fn take_bytes(&mut self, len: usize) -> &'static [u8] {
        let end = self.pos.checked_add(len).expect("weights cursor overflow");
        assert!(end <= self.bytes.len(), "weights blob truncated");
        let slice = &self.bytes[self.pos..end];
        self.pos = end;
        self.align16();
        slice
    }

    fn take_f32(&mut self, count: usize) -> &'static [f32] {
        let raw = self.take_bytes(count * 4);
        assert_eq!(raw.as_ptr().align_offset(core::mem::align_of::<f32>()), 0);
        // SAFETY: raw is 16-byte aligned, little-endian target is verified below, and length == count * 4.
        unsafe { slice::from_raw_parts(raw.as_ptr() as *const f32, count) }
    }

    fn take_i8(&mut self, count: usize) -> &'static [i8] {
        let raw = self.take_bytes(count);
        // SAFETY: i8 has alignment 1 and length == count.
        unsafe { slice::from_raw_parts(raw.as_ptr() as *const i8, count) }
    }

    fn take_u16(&mut self, count: usize) -> &'static [u16] {
        let raw = self.take_bytes(count * 2);
        assert_eq!(raw.as_ptr().align_offset(core::mem::align_of::<u16>()), 0);
        // SAFETY: raw is 16-byte aligned, little-endian target is verified below, and length == count * 2.
        unsafe { slice::from_raw_parts(raw.as_ptr() as *const u16, count) }
    }
}

#[cfg(not(target_endian = "little"))]
compile_error!("RNNoise weights parser assumes a little-endian target");

fn validate_sparse_idx(idx: &[u16], weights_len: usize, nb_inputs: usize, nb_outputs: usize) {
    assert_eq!(nb_outputs % 8, 0);
    let mut pos = 0usize;
    let mut rows_covered = 0usize;
    let mut total_blocks = 0usize;
    while pos < idx.len() {
        let nb_blocks = idx[pos] as usize;
        pos += 1;
        assert!(pos + nb_blocks <= idx.len(), "truncated sparse idx");
        for k in 0..nb_blocks {
            let col = idx[pos + k] as usize;
            assert!(col + 3 < nb_inputs && (col & 3) == 0, "invalid sparse col");
        }
        pos += nb_blocks;
        rows_covered += 8;
        total_blocks += nb_blocks;
    }
    assert_eq!(rows_covered, nb_outputs);
    assert_eq!(total_blocks * 32, weights_len);
}

fn parse_model() -> RNNoiseModel {
    let bytes: &'static [u8] = &RAW_WEIGHTS.0;
    assert_eq!(bytes.len(), WEIGHTS_LEN);
    assert_eq!((bytes.as_ptr() as usize) & 15, 0);
    assert_eq!(&bytes[0..4], EXPECTED_MAGIC);
    let version = u32::from_le_bytes(bytes[4..8].try_into().unwrap());
    let model_id = u32::from_le_bytes(bytes[8..12].try_into().unwrap());
    assert_eq!(version, EXPECTED_VERSION);
    assert_eq!(model_id, EXPECTED_MODEL_ID);

    let mut cur = Cursor::new(bytes);
    cur.pos = 16;

    let conv1 = DenseFloatLayer {
        weights: cur.take_f32(195 * 128),
        bias: cur.take_f32(128),
        nb_inputs: 195,
        nb_outputs: 128,
    };

    let conv2 = DenseInt8Layer {
        weights: cur.take_i8(384 * 384),
        scale: cur.take_f32(384),
        bias: cur.take_f32(384),
        nb_inputs: 384,
        nb_outputs: 384,
    };

    let mut parse_gru_in = || {
        let weights = cur.take_i8(147_456);
        let idx = cur.take_u16(4_752);
        validate_sparse_idx(idx, weights.len(), 384, 1152);
        SparseInt8Layer {
            weights,
            idx,
            scale: cur.take_f32(1152),
            bias: cur.take_f32(1152),
            diag: None,
            nb_inputs: 384,
            nb_outputs: 1152,
        }
    };
    let gru1_input = parse_gru_in();
    let gru2_input = parse_gru_in();
    let gru3_input = parse_gru_in();

    let mut parse_gru_rec = || {
        let weights = cur.take_i8(147_456);
        let idx = cur.take_u16(4_752);
        validate_sparse_idx(idx, weights.len(), 384, 1152);
        SparseInt8Layer {
            weights,
            idx,
            diag: Some(cur.take_f32(1152)),
            scale: cur.take_f32(1152),
            bias: cur.take_f32(1152),
            nb_inputs: 384,
            nb_outputs: 1152,
        }
    };
    let gru1_recurrent = parse_gru_rec();
    let gru2_recurrent = parse_gru_rec();
    let gru3_recurrent = parse_gru_rec();

    let dense_out = DenseFloatLayer {
        weights: cur.take_f32(384 * 32),
        bias: cur.take_f32(32),
        nb_inputs: 384,
        nb_outputs: 32,
    };

    let vad_dense = DenseFloatLayer {
        weights: cur.take_f32(384),
        bias: cur.take_f32(1),
        nb_inputs: 384,
        nb_outputs: 1,
    };

    assert_eq!(cur.pos, WEIGHTS_LEN);

    RNNoiseModel {
        conv1,
        conv2,
        gru1_input,
        gru1_recurrent,
        gru2_input,
        gru2_recurrent,
        gru3_input,
        gru3_recurrent,
        dense_out,
        vad_dense,
    }
}

static MODEL: OnceLock<RNNoiseModel> = OnceLock::new();

pub fn default_model() -> &'static RNNoiseModel {
    MODEL.get_or_init(parse_model)
}
