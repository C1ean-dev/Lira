use core::{ptr, slice};
use std::alloc::{alloc_zeroed, dealloc, Layout};

mod denoise;
mod fft;
mod nnet;
mod pitch;
mod tables;
mod weights;

pub use denoise::DenoiseState;

pub const FRAME_SIZE: usize = fft::FRAME_SIZE;

#[no_mangle]
pub extern "C" fn rnnoise_frame_size() -> usize {
    FRAME_SIZE
}

#[no_mangle]
pub extern "C" fn rnnoise_processing_delay() -> usize {
    denoise::PROCESSING_DELAY
}

#[no_mangle]
pub extern "C" fn rnnoise_create() -> *mut DenoiseState {
    Box::into_raw(DenoiseState::new())
}

/// # Safety
///
/// A non-null state must be a live pointer returned by `rnnoise_create`, with
/// exclusive access for the duration of this call.
#[no_mangle]
pub unsafe extern "C" fn rnnoise_destroy(state: *mut DenoiseState) {
    if !state.is_null() {
        drop(unsafe { Box::from_raw(state) });
    }
}

/// # Safety
///
/// A non-null state must be a live pointer returned by `rnnoise_create`, with
/// exclusive access for the duration of this call.
#[no_mangle]
pub unsafe extern "C" fn rnnoise_reset(state: *mut DenoiseState) {
    if let Some(state) = unsafe { state.as_mut() } {
        state.reset();
    }
}

/// Allocates a frame initialized to silence.
#[no_mangle]
pub extern "C" fn rnnoise_alloc_frame() -> *mut f32 {
    let layout = match Layout::array::<f32>(FRAME_SIZE) {
        Ok(layout) => layout,
        Err(_) => return core::ptr::null_mut(),
    };
    unsafe { alloc_zeroed(layout) as *mut f32 }
}

/// # Safety
///
/// A non-null frame pointer must come from `rnnoise_alloc_frame` and be released
/// once, after all access to the frame has ended.
#[no_mangle]
pub unsafe extern "C" fn rnnoise_free_frame(ptr: *mut f32) {
    if ptr.is_null() {
        return;
    }
    if let Ok(layout) = Layout::array::<f32>(FRAME_SIZE) {
        unsafe { dealloc(ptr as *mut u8, layout) };
    }
}

/// # Safety
///
/// A non-null state must be live and exclusively accessible. The input must
/// contain `FRAME_SIZE` initialized samples. The output must be writable for
/// `FRAME_SIZE` samples. Both frame pointers must be aligned and separate from
/// the state. The frames may overlap each other for in-place processing.
#[no_mangle]
pub unsafe extern "C" fn rnnoise_process_frame(
    state: *mut DenoiseState,
    output_ptr: *mut f32,
    input_ptr: *const f32,
) -> f32 {
    if state.is_null() || output_ptr.is_null() || input_ptr.is_null() {
        return 0.0;
    }
    let state = unsafe { &mut *state };
    let mut output = [0.0; FRAME_SIZE];
    let vad = {
        let input = unsafe { slice::from_raw_parts(input_ptr, FRAME_SIZE) };
        state.process_frame(&mut output, input)
    };
    unsafe { ptr::copy_nonoverlapping(output.as_ptr(), output_ptr, FRAME_SIZE) };
    if vad.is_finite() {
        vad.clamp(0.0, 1.0)
    } else {
        0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fft::{forward_transform, inverse_transform, Cpx, FREQ_SIZE, WINDOW_SIZE};
    use crate::weights::default_model;

    fn run_noise_test<F: FnMut(usize) -> f32>(mut gen: F) -> (f64, f64) {
        unsafe {
            let state = rnnoise_create();
            assert!(!state.is_null());
            let input_ptr = rnnoise_alloc_frame();
            let output_ptr = rnnoise_alloc_frame();
            assert!(!input_ptr.is_null());
            assert!(!output_ptr.is_null());

            let total_frames = 300;
            let mut tail_in_energy: f64 = 0.0;
            let mut tail_out_energy: f64 = 0.0;
            let mut tail_vad_sum: f64 = 0.0;
            let mut tail_frames: usize = 0;

            for frame_idx in 0..total_frames {
                let in_slice = slice::from_raw_parts_mut(input_ptr, FRAME_SIZE);
                for (i, sample) in in_slice.iter_mut().enumerate() {
                    let s = gen(frame_idx * FRAME_SIZE + i);
                    *sample = (s * 32768.0).clamp(-32768.0, 32767.0);
                }

                let vad = rnnoise_process_frame(state, output_ptr, input_ptr);
                assert!((0.0..=1.0).contains(&vad));

                if frame_idx >= 200 {
                    let out_slice = slice::from_raw_parts(output_ptr, FRAME_SIZE);
                    for i in 0..FRAME_SIZE {
                        let x = (in_slice[i] as f64) / 32768.0;
                        let y = (out_slice[i] as f64) / 32768.0;
                        tail_in_energy += x * x;
                        tail_out_energy += y * y;
                    }
                    tail_vad_sum += vad as f64;
                    tail_frames += 1;
                }
            }

            rnnoise_free_frame(input_ptr);
            rnnoise_free_frame(output_ptr);
            rnnoise_destroy(state);

            let attenuation_db = 10.0 * (tail_out_energy / tail_in_energy.max(1e-20)).log10();
            let mean_vad = tail_vad_sum / (tail_frames as f64);
            (attenuation_db, mean_vad)
        }
    }

    #[test]
    fn frame_size_matches_rnnoise_480() {
        assert_eq!(rnnoise_frame_size(), 480);
        assert_eq!(rnnoise_processing_delay(), 960);
    }

    #[test]
    fn processes_frames_in_place_and_resets_the_engine_to_silence() {
        unsafe {
            let state = rnnoise_create();
            let fresh_state = rnnoise_create();
            let frame = rnnoise_alloc_frame();
            let reference = rnnoise_alloc_frame();
            assert!(!frame.is_null() && !reference.is_null());

            let input: [f32; FRAME_SIZE] = core::array::from_fn(|i| (i as f32 * 0.04).sin() * 4000.0);
            for _ in 0..8 {
                frame.copy_from_nonoverlapping(input.as_ptr(), FRAME_SIZE);
                let in_place_vad = rnnoise_process_frame(state, frame, frame);
                let reference_vad = rnnoise_process_frame(fresh_state, reference, input.as_ptr());
                assert_eq!(in_place_vad, reference_vad);
                assert_eq!(
                    slice::from_raw_parts(frame, FRAME_SIZE),
                    slice::from_raw_parts(reference, FRAME_SIZE)
                );
            }

            rnnoise_reset(state);
            let silence = [0.0; FRAME_SIZE];
            assert_eq!(rnnoise_process_frame(state, frame, silence.as_ptr()), 0.0);
            assert_eq!(slice::from_raw_parts(frame, FRAME_SIZE), silence);

            rnnoise_destroy(state);
            rnnoise_destroy(fresh_state);
            rnnoise_free_frame(frame);
            rnnoise_free_frame(reference);
        }
    }

    #[test]
    fn replaces_non_finite_input_with_silence_without_affecting_later_frames() {
        let mut state = DenoiseState::new();
        let mut reference = DenoiseState::new();
        let mut input = [0.0; FRAME_SIZE];
        let mut output = [0.0; FRAME_SIZE];
        let mut expected = [0.0; FRAME_SIZE];
        input[0] = f32::NAN;
        input[1] = f32::INFINITY;
        input[2] = f32::NEG_INFINITY;
        state.process_frame(&mut output, &input);
        reference.process_frame(&mut expected, &[0.0; FRAME_SIZE]);
        for (i, sample) in input.iter_mut().enumerate() {
            *sample = (i as f32 * 0.04).sin() * 4000.0;
        }
        for _ in 0..8 {
            let vad = state.process_frame(&mut output, &input);
            let expected_vad = reference.process_frame(&mut expected, &input);
            assert_eq!(vad, expected_vad);
            assert_eq!(output, expected);
        }
    }

    #[test]
    fn null_pointers_are_safe() {
        unsafe {
            assert_eq!(
                rnnoise_process_frame(
                    core::ptr::null_mut(),
                    core::ptr::null_mut(),
                    core::ptr::null()
                ),
                0.0
            );
            rnnoise_destroy(core::ptr::null_mut());
            rnnoise_reset(core::ptr::null_mut());
            rnnoise_free_frame(core::ptr::null_mut());
        }
    }

    #[test]
    fn weights_blob_integrity() {
        let m = default_model();
        assert_eq!(m.conv1.nb_inputs, 195);
        assert_eq!(m.conv1.nb_outputs, 128);
        assert_eq!(m.conv2.nb_inputs, 384);
        assert_eq!(m.conv2.nb_outputs, 384);
        assert_eq!(m.gru1_input.nb_outputs, 1152);
        assert_eq!(m.gru2_recurrent.nb_outputs, 1152);
        assert_eq!(m.gru3_recurrent.nb_outputs, 1152);
        assert_eq!(m.dense_out.nb_outputs, 32);
        assert_eq!(m.vad_dense.nb_outputs, 1);
    }

    #[test]
    fn fft_roundtrip_accuracy() {
        let mut inp = [0.0_f32; WINDOW_SIZE];
        let mut lcg: u32 = 42;
        for s in &mut inp {
            lcg = lcg.wrapping_mul(1664525).wrapping_add(1013904223);
            *s = ((lcg >> 8) as f32 / (u32::MAX >> 8) as f32) * 2.0 - 1.0;
        }
        let mut spec = [Cpx::default(); FREQ_SIZE];
        let mut rec = [0.0_f32; WINDOW_SIZE];
        forward_transform(&mut spec, &inp);
        inverse_transform(&mut rec, &spec);
        let mut max_err = 0.0_f32;
        for i in 0..WINDOW_SIZE {
            max_err = max_err.max((inp[i] - rec[i]).abs());
        }
        assert!(max_err < 1e-4, "FFT roundtrip max_err={max_err}");
    }

    #[test]
    fn suppresses_steady_fan_noise_and_reports_valid_vad() {
        let mut lcg: u32 = 1234;
        let mut low_passed: f32 = 0.0;
        let (attenuation_db, mean_vad) = run_noise_test(|_| {
            lcg = lcg.wrapping_add(0x6d2b79f5);
            let mut t = lcg;
            t = (t ^ (t >> 15)).wrapping_mul(t | 1);
            t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
            let white = (((t ^ (t >> 14)) as f64) / 4294967296.0) * 2.0 - 1.0;
            low_passed = low_passed * 0.995 + (white as f32) * 0.05;
            low_passed * 0.1 * 3.0
        });
        assert!(attenuation_db < -25.0, "fan noise atten={attenuation_db:.2} dB");
        assert!(mean_vad < 0.15, "fan noise mean_vad={mean_vad:.3}");
    }

    #[test]
    fn suppresses_flat_white_hiss_like_rnnoise_02() {
        let mut lcg: u32 = 1234;
        let (attenuation_db, mean_vad) = run_noise_test(|_| {
            lcg = lcg.wrapping_add(0x6d2b79f5);
            let mut t = lcg;
            t = (t ^ (t >> 15)).wrapping_mul(t | 1);
            t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
            ((((t ^ (t >> 14)) as f64) / 4294967296.0) * 2.0 - 1.0) as f32 * 0.08
        });
        assert!(attenuation_db < -30.0, "white noise atten={attenuation_db:.2} dB");
        assert!(mean_vad < 0.1, "white noise mean_vad={mean_vad:.3}");
    }

    #[test]
    fn silence_input_produces_zero_vad_and_near_zero_output() {
        unsafe {
            let state = rnnoise_create();
            let input_ptr = rnnoise_alloc_frame();
            let output_ptr = rnnoise_alloc_frame();
            slice::from_raw_parts_mut(input_ptr, FRAME_SIZE).fill(0.0);
            for _ in 0..10 {
                let vad = rnnoise_process_frame(state, output_ptr, input_ptr);
                assert_eq!(vad, 0.0);
                let out = slice::from_raw_parts(output_ptr, FRAME_SIZE);
                assert!(out.iter().all(|v| v.abs() < 1e-6));
            }
            rnnoise_free_frame(input_ptr);
            rnnoise_free_frame(output_ptr);
            rnnoise_destroy(state);
        }
    }
}
