const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";

/**
 * Search places by human-readable name/address using OpenStreetMap Nominatim.
 */
export async function searchPlaces(query) {
  const q = query.trim();
  if (!q) return [];
  const url = `${NOMINATIM_BASE}/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error("Location lookup failed");
  }
  const data = await res.json();
  return data.map((item) => ({
    label: item.display_name,
    shortName: item.name || item.display_name.split(",")[0].trim(),
    latitude: Number(parseFloat(item.lat).toFixed(5)),
    longitude: Number(parseFloat(item.lon).toFixed(5)),
  }));
}

/**
 * Resolve a readable place name from map-pinned coordinates.
 */
export async function reverseGeocode(latitude, longitude) {
  try {
    const url = `${NOMINATIM_BASE}/reverse?format=json&lat=${latitude}&lon=${longitude}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.display_name) return null;
    const parts = data.display_name.split(",").map((s) => s.trim());
    return parts.slice(0, 2).join(", ");
  } catch {
    return null;
  }
}
