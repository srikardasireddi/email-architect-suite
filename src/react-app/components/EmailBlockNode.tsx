import { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { MoreHorizontal, Copy, Trash2, Edit3 } from 'lucide-react';
import { BLOCK_TYPE_CONFIG } from '@/shared/types';

// Default config in case the type is invalid (Prevents Crash)
const DEFAULT_CONFIG = BLOCK_TYPE_CONFIG['welcome'] || {
  label: 'Unknown Block',
  icon: '❓',
  color: 'text-gray-700',
  bgColor: 'bg-gray-50',
  borderColor: 'border-gray-200'
};

function EmailBlockNode({ data, selected }: NodeProps) {
  // --- CRASH FIX: Safety Check ---
  // If data.type is missing or invalid, use the default config.
  const config = (data && data.type && BLOCK_TYPE_CONFIG[data.type]) 
    ? BLOCK_TYPE_CONFIG[data.type] 
    : DEFAULT_CONFIG;
  // -------------------------------

  return (
    <div
      className={`relative w-64 bg-white rounded-xl shadow-sm border-2 transition-all group ${
        selected ? 'border-blue-500 shadow-md' : 'border-transparent'
      }`}
    >
      <div
        className={`absolute inset-0 rounded-xl border-2 opacity-50 pointer-events-none ${config.borderColor}`}
      />
      
      {/* Header */}
      <div className={`relative p-4 border-b ${config.borderColor} ${config.bgColor} rounded-t-xl`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{config.icon}</span>
            <div>
              <h3 className={`font-bold text-sm ${config.color}`}>
                {config.label}
              </h3>
              <p className="text-xs text-gray-500 font-medium line-clamp-1">
                {data.name || 'Untitled Block'}
              </p>
            </div>
          </div>
          
          {/* Quick Actions (Visible on Hover) */}
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/80 backdrop-blur rounded-lg p-1">
            <button 
              className="p-1 hover:bg-gray-100 rounded text-gray-600"
              onClick={(e) => {
                e.stopPropagation();
                data.onEdit && data.onEdit(data);
              }}
            >
              <Edit3 className="w-3 h-3" />
            </button>
            <button 
              className="p-1 hover:bg-gray-100 rounded text-gray-600"
              onClick={(e) => {
                e.stopPropagation();
                data.onDuplicate && data.onDuplicate(data);
              }}
            >
              <Copy className="w-3 h-3" />
            </button>
            <button 
              className="p-1 hover:bg-red-50 rounded text-red-500"
              onClick={(e) => {
                e.stopPropagation();
                data.onDelete && data.onDelete(data.id);
              }}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 bg-white rounded-b-xl">
        {data.subject_line ? (
          <div className="mb-2">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Subject</p>
            <p className="text-xs text-gray-700 line-clamp-2 font-medium">
              {data.subject_line}
            </p>
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic">No subject line set</p>
        )}
        
        {data.send_delay_hours !== undefined && (
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-500 bg-gray-50 p-2 rounded">
            <span className="font-medium">Delay:</span>
            {data.send_delay_hours === 0 
              ? 'Immediately' 
              : `${data.send_delay_hours} hours`}
          </div>
        )}
      </div>

      {/* Connection Handles */}
      <Handle
        type="target"
        position={Position.Top}
        className="!w-3 !h-3 !bg-gray-200 !border-2 !border-white transition-colors hover:!bg-blue-500"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-3 !h-3 !bg-gray-200 !border-2 !border-white transition-colors hover:!bg-blue-500"
      />
    </div>
  );
}

export default memo(EmailBlockNode);