import React, { useState, useEffect, useRef } from 'react';
import { APIProvider, Map, AdvancedMarker, useMap, MapMouseEvent } from '@vis.gl/react-google-maps';

interface LocationMapProps {
  onLocationSelect: (lat: number, lng: number) => void;
  initialPosition?: { lat: number; lng: number };
  assignedLocation?: { lat: number; lng: number; radius: number; name: string };
}

const LocationMapInner: React.FC<LocationMapProps> = ({
  onLocationSelect,
  initialPosition = { lat: 17.072036983980418, lng: -96.75978056140424 },
  assignedLocation,
}) => {
  console.log('LocationMapInner props:', { initialPosition, assignedLocation });
  
  const [center, setCenter] = useState(initialPosition);
  const [markerPosition, setMarkerPosition] = useState(initialPosition);
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  console.log('Map instance:', map);
  console.log('Current center:', center);
  console.log('Current markerPosition:', markerPosition);

  // Inicializar el círculo si hay una ubicación asignada
  useEffect(() => {
    if (!map || !assignedLocation) return;

    console.log('Creating circle with:', assignedLocation);
    
    // Círculo principal con efecto de pulso sutil
    circleRef.current = new google.maps.Circle({
      strokeColor: '#3b82f6',
      strokeOpacity: 0.9,
      strokeWeight: 3,
      fillColor: '#3b82f6',
      fillOpacity: 0.15,
      map,
      center: { lat: assignedLocation.lat, lng: assignedLocation.lng },
      radius: assignedLocation.radius,
    });

    // Animación sutil del círculo principal
    let opacity = 0.9;
    const pulseInterval = setInterval(() => {
      if (circleRef.current) {
        opacity = opacity === 0.9 ? 0.6 : 0.9;
        circleRef.current.setOptions({
          strokeOpacity: opacity,
          fillOpacity: opacity * 0.15
        });
      }
    }, 2000);

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      clearInterval(pulseInterval);
    };
  }, [map, assignedLocation]);

  // Manejar clics en el mapa
  const handleMapClick = (e: MapMouseEvent) => {
    if (!e.detail.latLng) return;
    const lat = e.detail.latLng.lat;
    const lng = e.detail.latLng.lng;
    setMarkerPosition({ lat, lng });
    setCenter({ lat, lng });
    if (circleRef.current) {
      circleRef.current.setCenter({ lat, lng });
    }
    onLocationSelect(lat, lng);
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <Map
        mapId="default-map"
        defaultCenter={center}
        defaultZoom={15}
        onClick={handleMapClick}
        style={{ height: '100%', width: '100%' }}
        gestureHandling={'greedy'}
        disableDefaultUI={false}
      >
        <AdvancedMarker position={markerPosition} />
      </Map>
    </div>
  );
};

const LocationMap: React.FC<LocationMapProps> = (props) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return <div>Error: Clave de API de Google Maps no configurada</div>;
  }
  return (
    <APIProvider apiKey={apiKey}>
      <LocationMapInner {...props} />
    </APIProvider>
  );
};

export default LocationMap;