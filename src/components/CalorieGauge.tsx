import React from 'react';

interface CalorieGaugeProps {
  eaten: number;
  target: number;
}

export const CalorieGauge: React.FC<CalorieGaugeProps> = ({ eaten, target }) => {
  const safeTarget = Math.max(target, 1);
  const ratio = Math.min(eaten / safeTarget, 1);
  const remaining = target - eaten;
  const isOver = remaining < 0;

  // Semicircle SVG arc math (radius 86, center 110,104)
  const radius = 84;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative w-full max-w-[290px]">
        <svg
          viewBox="0 0 220 128"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={`${eaten} of ${target} calories consumed`}
        >
          {/* Background track arc */}
          <path
            d="M 26 106 A 84 84 0 0 1 194 106"
            fill="none"
            stroke="#e3ede5"
            strokeWidth="14"
            strokeLinecap="round"
          />
          {/* Progress arc */}
          <path
            d="M 26 106 A 84 84 0 0 1 194 106"
            fill="none"
            stroke={isOver ? '#d97724' : '#18794e'}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        </svg>

        <div className="absolute inset-x-0 bottom-2 flex flex-col items-center text-center">
          <span className="text-3xl sm:text-[34px] font-bold tracking-tight text-[#14241b] tabular-nums leading-none">
            {eaten.toLocaleString()}
          </span>
          <span className="text-xs text-[#617168] mt-1.5 tabular-nums">
            of {target.toLocaleString()} kcal
          </span>
        </div>
      </div>

      <div className="w-full max-w-[290px] flex items-center justify-between text-xs pt-2 border-t border-[#e7efe8] mt-2">
        <div>
          <span className="text-[#617168] block">Eaten</span>
          <strong className="text-sm font-semibold text-[#14241b] tabular-nums">
            {eaten.toLocaleString()} kcal
          </strong>
        </div>
        <div className="text-right">
          <span className="text-[#617168] block">
            {isOver ? 'Over target' : 'Remaining'}
          </span>
          <strong
            className={`text-sm font-semibold tabular-nums ${
              isOver ? 'text-[#b85a12]' : 'text-[#18794e]'
            }`}
          >
            {Math.abs(remaining).toLocaleString()} kcal
          </strong>
        </div>
      </div>
    </div>
  );
};
