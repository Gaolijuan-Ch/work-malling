import React from 'react';

interface AvatarProps {
  name: string;
  url?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({ name, url, size = 'md', className = '' }) => {
  const sizeClasses = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-16 h-16 text-xl',
    xl: 'w-24 h-24 text-3xl'
  };

  const containerClasses = `rounded-full flex items-center justify-center font-bold text-white overflow-hidden bg-indigo-600 ${sizeClasses[size]} ${className}`;

  if (url) {
    return (
      <div className={containerClasses}>
        <img src={url} alt={name} className="w-full h-full object-cover" />
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      {name ? name.charAt(0).toUpperCase() : '?'}
    </div>
  );
};