import React from 'react';
import { GiftOutlined, CheckCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Select } from 'antd';
import UserAvatar from '../components/cards/UserAvatar';

interface BirthdaysSectionProps {
  cumpleaniosMes: { nombre: string, fecha: string, photoUrl?: string | null }[];
  loadingCumpleanios: boolean;
  selectedMonth: number;
  onChangeMonth: (month: number) => void;
}

const BirthdaysSection: React.FC<BirthdaysSectionProps> = ({ cumpleaniosMes, loadingCumpleanios, selectedMonth, onChangeMonth }) => {
  const currentYear = dayjs().year();
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    return {
      value: m,
      label: dayjs().month(i).format('MMMM'),
    };
  });

  // Calcular estado del cumpleaños
  const getBirthdayStatus = (fecha: string) => {
    const [day, month] = fecha.split('/').map(Number);
    const birthdayThisYear = dayjs(`${currentYear}-${month}-${day}`);
    const diffDays = Math.ceil(birthdayThisYear.diff(dayjs(), 'day', true));

    if (diffDays === 0) {
      return { status: 'today', message: '¡Es hoy!', color: 'yellow', icon: <GiftOutlined /> };
    } else if (diffDays > 0) {
      return { status: 'upcoming', message: `Faltan ${diffDays} día${diffDays === 1 ? '' : 's'}`, color: 'purple', icon: <GiftOutlined /> };
    } else {
      return { status: 'past', message: '¡Ya pasó!', color: 'gray', icon: <CheckCircleOutlined /> };
    }
  };

  return (
    <div className="bg-gradient-to-br from-white via-pink-50 to-purple-50 rounded-2xl shadow-xl p-6 mb-8 w-full relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-3 bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-600 animate-gradient"></div>
      <h2 className="text-2xl font-bold mb-6 text-transparent bg-clip-text bg-gradient-to-r from-pink-600 to-purple-600 flex items-center gap-3">
        <GiftOutlined className="text-pink-600 text-2xl" />
        Cumpleaños
      </h2>
      <div className="mb-4">
        <Select
          value={selectedMonth}
          onChange={(v) => onChangeMonth(v)}
          options={monthOptions}
          className="w-full"
        />
      </div>
      {loadingCumpleanios ? (
        <div className="text-center text-purple-600 animate-spin text-xl">
          <GiftOutlined /> Cargando...
        </div>
      ) : cumpleaniosMes.length === 0 ? (
        <div className="text-center text-gray-600 text-lg">No hay cumpleaños en este mes.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cumpleaniosMes.map((item, index) => {
            const { status, message } = getBirthdayStatus(item.fecha);
            return (
              <div
                key={item.nombre + item.fecha}
                className={`flex items-center gap-4 p-4 rounded-xl shadow-md transition-all duration-300 transform hover:scale-105 hover:shadow-2xl animate-slide-in ${status === 'today' ? 'bg-yellow-50 border-2 border-yellow-300' : 'bg-white border border-gray-200'
                  }`}
                style={{ animationDelay: `${index * 150}ms` }}
              >
                <div className="flex-shrink-0">
                  <UserAvatar
                    photoUrl={item.photoUrl}
                    nombre={item.nombre}
                    size={48}
                    shape="circle"
                    className={`${status === 'today' ? 'border-2 border-yellow-300' : status === 'upcoming' ? 'border-2 border-purple-300' : 'border-2 border-gray-300'
                      }`}
                  />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-lg text-gray-800">{item.fecha}</span>
                    <span className="font-semibold text-gray-900">{item.nombre}</span>
                  </div>
                  <p className={`text-sm font-medium ${status === 'today' ? 'text-yellow-700' : status === 'upcoming' ? 'text-purple-700' : 'text-gray-600'
                    }`}>
                    {message}
                  </p>
                </div>
                <span className={`text-sm font-bold px-3 py-1 rounded-full ${status === 'today' ? 'bg-yellow-400 text-yellow-900' : status === 'upcoming' ? 'bg-purple-200 text-purple-900' : 'bg-gray-200 text-gray-700'
                  }`}>
                  {status === 'today' ? '¡Hoy!' : status === 'upcoming' ? 'Próximo' : 'Pasado'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BirthdaysSection;