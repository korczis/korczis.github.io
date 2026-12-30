//! A flat picture as a palette PNG: the colours it uses most, and every other pixel (the smoothed
//! edges) as the nearest of them. No dithering, so the same picture is always the same bytes.

pub const COLOURS: usize = 24;

/// Five bits a channel: the cell of a colour in the histogram.
fn cell(p: [u8; 3]) -> usize {
    (usize::from(p[0] >> 3) << 10) | (usize::from(p[1] >> 3) << 5) | usize::from(p[2] >> 3)
}

fn distance(a: [u8; 3], b: [u8; 3]) -> i32 {
    let d = |i: usize| i32::from(a[i]) - i32::from(b[i]);
    3 * d(0) * d(0) + 6 * d(1) * d(1) + d(2) * d(2)
}

/// Opaque RGBA pixels -> (palette, one index a pixel).
pub fn index(rgba: &[u8]) -> (Vec<[u8; 3]>, Vec<u8>) {
    let mut cells = vec![(0u32, [0u64; 3]); 1 << 15];
    for p in rgba.chunks_exact(4) {
        let c = &mut cells[cell([p[0], p[1], p[2]])];
        c.0 += 1;
        for i in 0..3 {
            c.1[i] += u64::from(p[i]);
        }
    }
    let mut used: Vec<usize> = (0..cells.len()).filter(|i| cells[*i].0 > 0).collect();
    used.sort_by_key(|i| (std::cmp::Reverse(cells[*i].0), *i));
    let mean = |i: usize| {
        let (n, sum) = cells[i];
        [0, 1, 2].map(|k| ((sum[k] + u64::from(n) / 2) / u64::from(n)) as u8)
    };
    let palette: Vec<[u8; 3]> = used.iter().take(COLOURS).map(|i| mean(*i)).collect();
    let mut nearest = vec![0u8; 1 << 15];
    for i in used {
        let own = mean(i);
        let best = (0..palette.len()).min_by_key(|k| distance(palette[*k], own));
        nearest[i] = best.unwrap_or(0) as u8;
    }
    let pixels = rgba.chunks_exact(4).map(|p| nearest[cell([p[0], p[1], p[2]])]).collect();
    (palette, pixels)
}

pub fn png(rgba: &[u8], width: u32, height: u32) -> Vec<u8> {
    let (palette, pixels) = index(rgba);
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, width, height);
    encoder.set_color(png::ColorType::Indexed);
    encoder.set_depth(png::BitDepth::Eight);
    encoder.set_palette(palette.concat());
    encoder.set_compression(png::Compression::Best);
    encoder.set_filter(png::FilterType::NoFilter);
    let mut writer = encoder.write_header().expect("a header in memory");
    writer.write_image_data(&pixels).expect("one byte a pixel");
    writer.finish().expect("an end in memory");
    out
}
