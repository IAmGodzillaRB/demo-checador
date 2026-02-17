import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Spin } from 'antd';
import LocationMap from '../../components/LocationMap';
import { EnvironmentOutlined } from '@ant-design/icons';
import { db, doc, getDoc, updateDoc } from '../../services/firebaseConfig';
import { Ubicacion } from '../../types/Ubicacion';
import EditUbicacionModal from '../../components/modals/EditUbicacionModal';

const LocationMapPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null);
  const [loading, setLoading] = useState(true);
  const [openEditModal, setOpenEditModal] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  useEffect(() => {
    const fetchUbicacion = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const docRef = doc(db, 'ubicaciones', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const ubicacionData = { id: docSnap.id, ...docSnap.data() } as Ubicacion;
          console.log('Ubicación obtenida:', ubicacionData);
          setUbicacion(ubicacionData);
        } else {
          console.log('Ubicación no encontrada en Firestore');
          setUbicacion(null);
        }
      } catch (error) {
        console.error('Error al obtener ubicación:', error);
        setUbicacion(null);
      } finally {
        setLoading(false);
      }
    };
    fetchUbicacion();
  }, [id]);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen w-screen">
        <Spin size="large" />
      </div>
    );
  }

  if (!ubicacion) {
    return (
      <div className="flex flex-col justify-center items-center h-screen w-screen">
        <h2 className="text-xl font-bold mb-4">Ubicación no encontrada</h2>
        <Button type="primary" onClick={() => navigate(-1)}>Volver</Button>
      </div>
    );
  }

  // Guardar cambios de edición
  const handleEditUbicacion = async (values: any) => {
    if (!ubicacion) return;
    setEditLoading(true);
    try {
      await updateDoc(doc(db, 'ubicaciones', ubicacion.id), {
        nombre: values.nombre,
        latitud: values.latitud,
        longitud: values.longitud,
        radio: values.radio,
        activa: ubicacion.activa ?? true,
      });
      setUbicacion({ ...ubicacion, ...values });
      setOpenEditModal(false);
    } catch (error) {
      // Aquí podrías mostrar una notificación de error
      console.error('Error al actualizar ubicación:', error);
    } finally {
      setEditLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-screen bg-gray-100">
      <div className="w-full max-w-2xl mx-auto px-6 py-8 flex flex-col flex-1 h-full bg-white shadow-lg rounded-lg mt-8">
        {/* Header visual estilo UsersManagement con animación */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4 animate-fade-in-down">
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-xl shadow-lg">
              <EnvironmentOutlined style={{ fontSize: 28, color: '#fff' }} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800 mb-1">{ubicacion.nombre}</h1>
              <p className="text-slate-600 text-sm">Radio de cobertura: {ubicacion.radio}m • Coordenadas: {ubicacion.latitud.toFixed(6)}, {ubicacion.longitud.toFixed(6)}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              type="default"
              onClick={() => navigate(-1)}
              size="large"
              className="rounded-lg border border-blue-200 text-blue-700 font-semibold shadow-sm hover:bg-blue-50"
            >
              Volver
            </Button>
            <Button
              type="primary"
              onClick={() => setOpenEditModal(true)}
              size="large"
              className="rounded-lg border border-blue-500 bg-blue-500 text-white font-semibold shadow-sm hover:bg-blue-600"
              icon={<EnvironmentOutlined />}
            >
              Editar
            </Button>
          </div>
        </div>
        {/* Contenedor del mapa con animación */}
        <div className="animate-fade-in-up" style={{ width: '100%', height: '60vh', borderRadius: '1rem', overflow: 'hidden', boxShadow: '0 2px 16px rgba(30,64,175,0.08)' }}>
          <LocationMap
            onLocationSelect={() => {}}
            initialPosition={{ lat: ubicacion.latitud, lng: ubicacion.longitud }}
            assignedLocation={{ lat: ubicacion.latitud, lng: ubicacion.longitud, radius: ubicacion.radio, name: ubicacion.nombre }}
          />
        </div>
        {/* Animaciones CSS */}
        <style>{`
          @keyframes fadeInDown {
            0% { opacity: 0; transform: translateY(-40px) scale(0.95); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          @keyframes fadeInUp {
            0% { opacity: 0; transform: translateY(40px) scale(0.95); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          .animate-fade-in-down {
            animation: fadeInDown 0.8s cubic-bezier(.39,.575,.565,1);
          }
          .animate-fade-in-up {
            animation: fadeInUp 0.8s cubic-bezier(.39,.575,.565,1);
          }
        `}</style>
        {/* Modal de edición de ubicación */}
        <EditUbicacionModal
          open={openEditModal}
          onClose={() => setOpenEditModal(false)}
          onSubmit={handleEditUbicacion}
          loading={editLoading}
          ubicacion={ubicacion}
        />
      </div>
    </div>
  );
};

export default LocationMapPage; 