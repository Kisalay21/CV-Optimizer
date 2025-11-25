import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

interface RadialProgressProps {
  score: number;
}

const RadialProgress: React.FC<RadialProgressProps> = ({ score }) => {
  const data = [
    { name: 'Score', value: score },
    { name: 'Remaining', value: 100 - score },
  ];
  
  // Color logic: Red < 50, Yellow < 75, Green >= 75
  const getColor = (val: number) => {
    if (val < 50) return '#ef4444'; // red-500
    if (val < 75) return '#eab308'; // yellow-500
    return '#22c55e'; // green-500
  };

  const activeColor = getColor(score);

  return (
    <div className="relative h-48 w-48 mx-auto">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={80}
            startAngle={180}
            endAngle={0}
            paddingAngle={5}
            dataKey="value"
            stroke="none"
          >
            <Cell key="score" fill={activeColor} />
            <Cell key="remaining" fill="#e2e8f0" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-8">
        <span className="text-4xl font-bold text-slate-800">{score}%</span>
        <span className="text-sm font-medium text-slate-500">Match Score</span>
      </div>
    </div>
  );
};

export default RadialProgress;