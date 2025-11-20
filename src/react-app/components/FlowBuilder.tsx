import { useCallback, useMemo, useEffect, useRef } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Connection,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  MiniMap,
  BackgroundVariant,
} from 'reactflow';
import 'reactflow/dist/style.css';

import EmailBlockNode from './EmailBlockNode';
import UndoRedoControls from './UndoRedoControls';
import useUndoRedo from '@/react-app/hooks/useUndoRedo';
import { EmailBlock, Connection as DBConnection, BLOCK_TYPE_CONFIG, CONDITION_TYPE_CONFIG } from '@/shared/types';

const nodeTypes = {
  emailBlock: EmailBlockNode,
};

interface FlowBuilderProps {
  blocks: EmailBlock[];
  connections: DBConnection[];
  onUpdateBlock: (blockId: string, updates: { position_x: number; position_y: number }) => void;
  onEditBlock: (block: EmailBlock) => void;
  onDeleteBlock: (blockId: string) => void;
  onDuplicateBlock: (block: EmailBlock) => void;
  onCreateConnection: (sourceId: string, targetId: string) => void;
  onDeleteConnection: (connectionId: string) => void;
}

interface FlowState {
  blocks: EmailBlock[];
  connections: DBConnection[];
}

export default function FlowBuilder({
  blocks,
  connections,
  onUpdateBlock,
  onEditBlock,
  onDeleteBlock,
  onDuplicateBlock,
  onCreateConnection,
  onDeleteConnection,
}: FlowBuilderProps) {
  
  // Initialize undo/redo state
  const {
    state: flowState,
    setState: setFlowState,
    updatePresent,
    undo,
    redo,
    canUndo,
    canRedo,
    reset,
    hasUnsavedChanges
  } = useUndoRedo<FlowState>({
    blocks: blocks || [],
    connections: connections || [],
  });

  // Track if we're in the middle of applying undo/redo
  const isApplyingHistoryRef = useRef(false);

  // Track previous counts to detect changes
  const prevBlockCountRef = useRef<number>(0);
  const prevConnectionCountRef = useRef<number>(0);
  const initializedRef = useRef(false);

  // --- SYNCHRONIZATION LOGIC ---
  useEffect(() => {
    // 1. If we are currently Undoing/Redoing, DO NOT sync with server.
    // This prevents the "jump back" bug.
    if (isApplyingHistoryRef.current) {
      return;
    }

    const isInitialLoad = !initializedRef.current;
    const currentBlockCount = blocks?.length || 0;
    const currentConnectionCount = connections?.length || 0;
    
    if (isInitialLoad) {
      const newState = {
        blocks: blocks || [],
        connections: connections || [],
      };
      reset(newState);
      prevBlockCountRef.current = currentBlockCount;
      prevConnectionCountRef.current = currentConnectionCount;
      initializedRef.current = true;
    } else {
      const blocksChanged = currentBlockCount !== prevBlockCountRef.current;
      const connectionsChanged = currentConnectionCount !== prevConnectionCountRef.current;
      
      // Check if content changed (deep comparison)
      const blockContentChanged = !blocksChanged && blocks && flowState.blocks && 
        JSON.stringify(blocks) !== JSON.stringify(flowState.blocks);
      
      if (blocksChanged || connectionsChanged || blockContentChanged) {
        updatePresent({
          blocks: blocks || [],
          connections: connections || [],
        });
        prevBlockCountRef.current = currentBlockCount;
        prevConnectionCountRef.current = currentConnectionCount;
      }
    }
  }, [blocks, connections, reset, updatePresent, flowState.blocks]); 

  // Use flow state for current blocks and connections
  const currentBlocks = flowState.blocks;
  const currentConnections = flowState.connections;

  // Handle block deletion
  const handleDeleteBlock = useCallback((blockId: string) => {
    setFlowState((prevState) => ({
      blocks: prevState.blocks.filter(block => block.id !== blockId),
      connections: prevState.connections.filter(conn => 
        conn.source_block_id !== blockId && conn.target_block_id !== blockId
      ),
    }));
    
    if (!isApplyingHistoryRef.current) {
      onDeleteBlock(blockId);
    }
  }, [setFlowState, onDeleteBlock]);

  // Handle connection deletion
  const handleDeleteConnection = useCallback((connectionId: string) => {
    setFlowState((prevState) => ({
      ...prevState,
      connections: prevState.connections.filter(conn => conn.id !== connectionId),
    }));
    
    if (!isApplyingHistoryRef.current) {
      onDeleteConnection(connectionId);
    }
  }, [setFlowState, onDeleteConnection]);

  // --- FIXED UNDO/REDO HANDLERS ---
  const handleUndo = useCallback(() => {
    isApplyingHistoryRef.current = true; // Lock the sync
    undo();
    
    // Release the lock after React finishes rendering
    setTimeout(() => {
      isApplyingHistoryRef.current = false;
    }, 100);
  }, [undo]);

  const handleRedo = useCallback(() => {
    isApplyingHistoryRef.current = true; // Lock the sync
    redo();
    
    setTimeout(() => {
      isApplyingHistoryRef.current = false;
    }, 100);
  }, [redo]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'z' && !event.shiftKey) {
        event.preventDefault();
        if (canUndo) handleUndo();
      }
      if (((event.ctrlKey || event.metaKey) && event.key === 'y') || 
          ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'Z')) {
        event.preventDefault();
        if (canRedo) handleRedo();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, canUndo, canRedo]);

  // React Flow Nodes
  const nodes: Node[] = useMemo(() => 
    currentBlocks.map((block) => {
      // Use the block from STATE (Undo history), not the prop (Server)
      // This ensures the UI shows where the block was *in the past*
      return {
        id: block.id,
        type: 'emailBlock',
        position: { x: block.position_x, y: block.position_y },
        data: {
          ...block, 
          onEdit: onEditBlock,
          onDelete: handleDeleteBlock,
          onDuplicate: onDuplicateBlock,
        },
      };
    }),
    [currentBlocks, onEditBlock, handleDeleteBlock, onDuplicateBlock]
  );

  // React Flow Edges
  const edges: Edge[] = useMemo(() => 
    currentConnections.map((connection) => {
      const conditionConfig = CONDITION_TYPE_CONFIG[connection.condition_type as keyof typeof CONDITION_TYPE_CONFIG];
      
      let displayLabel = undefined;
      if (connection.custom_label?.trim()) {
        displayLabel = connection.custom_label.trim();
      } else if (connection.condition_type !== 'default') {
        displayLabel = conditionConfig?.label || connection.condition_type;
      }
      
      return {
        id: connection.id,
        source: connection.source_block_id,
        target: connection.target_block_id,
        type: 'smoothstep',
        animated: connection.condition_type !== 'default' || !!connection.custom_label,
        style: {
          stroke: connection.custom_label ? '#8b5cf6' : 
                  connection.condition_type === 'default' ? '#6366f1' : 
                  connection.condition_type.includes('not') ? '#ef4444' : '#10b981',
          strokeWidth: 2,
        },
        label: displayLabel,
        labelStyle: {
          fontSize: 11,
          fontWeight: 500,
          color: connection.custom_label ? '#8b5cf6' : conditionConfig?.color || '#6b7280'
        },
        labelBgStyle: { fill: '#ffffff', fillOpacity: 0.9, rx: 4, ry: 4 },
      };
    }),
    [currentConnections]
  );

  const [reactFlowNodes, setNodes, onNodesChange] = useNodesState(nodes);
  const [reactFlowEdges, setEdges, onEdgesChange] = useEdgesState(edges);

  useMemo(() => setNodes(nodes), [nodes, setNodes]);
  useMemo(() => setEdges(edges), [edges, setEdges]);

  // Handle Drag
  const onNodeDragStop = useCallback((_event: React.MouseEvent, node: Node) => {
    // Update HISTORY first
    setFlowState((prevState) => ({
      ...prevState,
      blocks: prevState.blocks.map(block => 
        block.id === node.id
          ? { ...block, position_x: Math.round(node.position.x), position_y: Math.round(node.position.y) }
          : block
      ),
    }));
    // Update SERVER second
    onUpdateBlock(node.id, {
      position_x: Math.round(node.position.x),
      position_y: Math.round(node.position.y),
    });
  }, [setFlowState, onUpdateBlock]);

  const onConnect = useCallback((params: Connection) => {
    if (params.source && params.target) onCreateConnection(params.source, params.target);
  }, [onCreateConnection]);

  const onEdgeDoubleClick = useCallback((event: React.MouseEvent, edge: Edge) => {
    event.preventDefault();
    handleDeleteConnection(edge.id);
  }, [handleDeleteConnection]);

  const getMiniMapNodeColor = (node: Node) => {
    const block = currentBlocks.find(b => b.id === node.id);
    if (!block) return '#gray';
    const config = BLOCK_TYPE_CONFIG[block.type];
    return config.borderColor.includes('blue') ? '#3b82f6' : '#6b7280';
  };

  return (
    <div className="flex-1 h-full bg-gray-50">
      <ReactFlow
        nodes={reactFlowNodes}
        edges={reactFlowEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onEdgeDoubleClick={onEdgeDoubleClick}
        nodeTypes={nodeTypes}
        fitView={currentBlocks.length === 0}
        minZoom={0.1}
        maxZoom={2}
        defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
        snapToGrid
        snapGrid={[20, 20]}
      >
        <div className="absolute top-4 left-4 z-10">
          <UndoRedoControls
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls position="bottom-right" />
        <MiniMap nodeColor={getMiniMapNodeColor} position="top-right" />
      </ReactFlow>

      {currentBlocks.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
           <div className="text-center p-8 bg-white rounded-2xl shadow-lg border-2 border-dashed border-gray-300 max-w-md">
            <h3 className="text-xl font-bold text-gray-900">Start Building</h3>
            <p className="text-gray-600">Drag blocks from the sidebar.</p>
           </div>
        </div>
      )}
    </div>
  );
}