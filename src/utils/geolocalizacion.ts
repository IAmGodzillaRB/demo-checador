// src/utils/geolocalizacion.ts
export function calcularDistancia(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // radio de la tierra en metros
  const toRad = (v: number) => v * Math.PI / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

export const getCurrentPosition = async (): Promise<{ lat: number; lng: number } | null> => {
  if (!navigator.onLine) {
    const ultimaUbicacion = JSON.parse(localStorage.getItem('ultimaUbicacion') || '{}');
    if (ultimaUbicacion.lat && ultimaUbicacion.lng) {
      console.log('Usando última ubicación conocida:', ultimaUbicacion);
      return ultimaUbicacion;
    }
    console.log('No hay ubicación disponible offline');
    return null;
  }

  try {
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    });
    const currentPosition = { lat: position.coords.latitude, lng: position.coords.longitude };
    localStorage.setItem('ultimaUbicacion', JSON.stringify(currentPosition));
    return currentPosition;
  } catch (err) {
    console.error('Error al obtener geolocalización:', err);
    return null;
  }
};