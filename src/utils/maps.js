// Ambil koordinat dari link / teks Google Maps (tanpa API key)
//
// Contoh yang didukung:
//   https://www.google.com/maps/place/.../@-6.97,110.29,17z/data=!3d-6.9764692!4d110.3010682
//   https://www.google.com/maps?q=-6.9764692,110.3010682
//   -6.9764692, 110.3010682   (klik kanan titik di Google Maps -> klik angka koordinat)
// Link pendek (maps.app.goo.gl) tidak berisi koordinat -> dibuka oleh backend.
export function parseCoordinates(text = '') {
  const angka = '(-?\\d{1,3}\\.\\d+)';
  const pola = [
    new RegExp(`!3d${angka}!4d${angka}`),
    new RegExp(`[?&](?:q|query|ll|destination)=${angka},\\s*${angka}`),
    new RegExp(`@${angka},${angka}`),
    new RegExp(`^\\s*${angka}\\s*,\\s*${angka}\\s*$`),
  ];

  let teks = text;
  try {
    teks = decodeURIComponent(text);
  } catch {
    // biarkan apa adanya
  }

  for (const regex of pola) {
    const cocok = teks.match(regex);
    if (cocok) {
      const latitude = Number(cocok[1]);
      const longitude = Number(cocok[2]);
      if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
    }
  }
  return null;
}

// Peta Google Maps gratis tanpa API key (mode embed)
export function getEmbedUrl(latitude, longitude, zoom = 17) {
  return `https://maps.google.com/maps?q=${latitude},${longitude}&z=${zoom}&output=embed`;
}

// Meter per piksel peta (proyeksi Web Mercator, ukuran tile 256 px) pada zoom & latitude tertentu.
// Contoh zoom 17 di Semarang (lat -6.97) -> sekitar 1,19 meter per piksel.
export function meterPerPiksel(latitude, zoom) {
  return (156543.03392 * Math.cos((Number(latitude) * Math.PI) / 180)) / 2 ** zoom;
}

// Zoom terbesar agar lingkaran radius masih muat (jari-jari maksimal `maksPiksel` piksel)
export function zoomUntukRadius(latitude, radius, maksPiksel) {
  for (let zoom = 19; zoom > 3; zoom -= 1) {
    if (radius / meterPerPiksel(latitude, zoom) <= maksPiksel) return zoom;
  }
  return 3;
}

// Buka titik di Google Maps (tab baru)
export function getMapsUrl(latitude, longitude) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}
