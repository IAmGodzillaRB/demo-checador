import React from 'react';

interface KpiCardProps {
  color: 'green' | 'red' | 'blue';
  value: string | number;
  title: string;
  description: string;
  loading?: boolean;
  onClick?: () => void;
}

const colorStyles = {
  green: {
    bg: 'bg-gradient-to-br from-green-200/40 to-green-400/10',
    border: 'border-green-200/40',
    value: 'text-green-700',
    title: 'text-green-800',
    desc: 'text-green-500',
    hover: 'hover:bg-green-100/60',
  },
  red: {
    bg: 'bg-gradient-to-br from-red-200/40 to-red-400/10',
    border: 'border-red-200/40',
    value: 'text-red-700',
    title: 'text-red-800',
    desc: 'text-red-500',
    hover: 'hover:bg-red-100/60',
  },
  blue: {
    bg: 'bg-gradient-to-br from-blue-200/40 to-blue-400/10',
    border: 'border-blue-200/40',
    value: 'text-blue-700',
    title: 'text-blue-800',
    desc: 'text-blue-500',
    hover: 'hover:bg-blue-100/60',
  },
};

const KpiCard: React.FC<KpiCardProps> = ({ color, value, title, description, loading, onClick }) => {
  const styles = colorStyles[color];
  return (
    <button
      className={`rounded-2xl p-6 flex flex-col items-center w-full shadow transition ${styles.bg} border ${styles.border} ${styles.hover}`}
      onClick={onClick}
      type="button"
    >
      <span className={`text-3xl font-bold mb-2 ${styles.value}`}>{loading ? '...' : value}</span>
      <span className={`font-semibold ${styles.title}`}>{title}</span>
      <span className={`text-xs mt-1 ${styles.desc}`}>{description}</span>
    </button>
  );
};

export default KpiCard; 