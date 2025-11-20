import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import { Loader2, Plus, ArrowLeft, Settings } from 'lucide-react';
import FlowBuilder from '@/react-app/components/FlowBuilder';
import BlockSidebar from '@/react-app/components/BlockSidebar';
import EmailBlockModal from '@/react-app/components/EmailBlockModal';
import { Sequence, EmailBlock, EmailBlockTypeT, Connection } from '@/shared/types';

// --- API HELPERS (To replace the hook and ensure it works) ---
const api = {
  fetchSequence: async (id: string) => {
    const res = await fetch(`/api/sequences/${id}`);
    if (!res.ok) throw new Error('Failed');
    return res.json();
  },
  createBlock: async (seqId: string, type: string, x: number, y: number) => {
    const res = await fetch(`/api/sequences/${seqId}/blocks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, name: 'New Email', position_x: x, position_y: y })
    });
    return res.json();
  },
  updateBlock: async (blockId: string, data: any) => {
    await fetch(`/api/blocks/${blockId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  },
  deleteBlock: async (blockId: string) => {
    await fetch(`/api/blocks/${blockId}`, { method: 'DELETE' });
  },
  createConnection: async (seqId: string, sourceId: string, targetId: string) => {
    const res = await fetch('/api/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sequence_id: seqId, source_block_id: sourceId, target_block_id: targetId, condition_type: 'default' })
    });
    return res.json();
  },
  deleteConnection: async (connId: string) => {
    await fetch(`/api/connections/${connId}`, { method: 'DELETE' });
  }
};

export default function Home() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const sequenceId = searchParams.get('sequence');

  // State
  const [sequence, setSequence] = useState<Sequence | null>(null);
  const [blocks, setBlocks] = useState<EmailBlock[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [editingBlock, setEditingBlock] = useState<EmailBlock | null>(null);

  // 1. If no sequence ID, go to Dashboard (Don't show Login)
  useEffect(() => {
    if (!sequenceId) {
      navigate('/dashboard');
    }
  }, [sequenceId, navigate]);

  // 2. Load Sequence Data
  const loadData = useCallback(async () => {
    if (!sequenceId) return;
    setLoading(true);
    try {
      const data = await api.fetchSequence(sequenceId);
      setSequence(data.sequence);
      setBlocks(data.blocks || []);
      setConnections(data.connections || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [sequenceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // --- HANDLERS FOR BUILDER ---

  const handleAddBlock = async (type: EmailBlockTypeT, useAI = false) => {
    if (!sequenceId) return;
    // Position new block in center of view (approx)
    const newBlock = await api.createBlock(sequenceId, type, 250, 100);
    setBlocks(prev => [...prev, newBlock]);
    
    // If AI was clicked (from Task 4 requirement in sidebar, though we moved it), 
    // we can handle it here, but since we moved it to Modal, this might just be a standard add.
    if (useAI) {
        setEditingBlock(newBlock); // Open modal immediately
    }
  };

  const handleUpdateBlockPos = async (id: string, pos: { position_x: number; position_y: number }) => {
    // Optimistic update
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, ...pos } : b));
    // API update
    await api.updateBlock(id, pos);
  };

  const handleEditBlock = (block: EmailBlock) => {
    setEditingBlock(block);
  };

  const handleSaveBlockContent = async (id: string, updates: Partial<EmailBlock>) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, ...updates } : b));
    await api.updateBlock(id, updates);
  };

  const handleDeleteBlock = async (id: string) => {
    setBlocks(prev => prev.filter(b => b.id !== id));
    setConnections(prev => prev.filter(c => c.source_block_id !== id && c.target_block_id !== id));
    await api.deleteBlock(id);
  };

  const handleCreateConnection = async (sourceId: string, targetId: string) => {
    if (!sequenceId) return;
    // Prevent duplicates
    if (connections.some(c => c.source_block_id === sourceId && c.target_block_id === targetId)) return;
    
    const newConn = await api.createConnection(sequenceId, sourceId, targetId);
    setConnections(prev => [...prev, newConn]);
  };

  const handleDeleteConnection = async (id: string) => {
    setConnections(prev => prev.filter(c => c.id !== id));
    await api.deleteConnection(id);
  };

  if (!sequenceId) return null; // Redirecting...

  if (loading && !sequence) {
    return (
      <div className="flex h-screen items-center justify-center bg-white">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <span className="ml-2 text-gray-600">Loading Builder...</span>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Sidebar */}
      <BlockSidebar
        onAddBlock={handleAddBlock}
        isCollapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        selectedSequence={sequence}
        onExport={() => {}}
      />

      {/* Main Canvas Area */}
      <div className="flex-1 flex flex-col h-full relative">
        {/* Top Bar */}
        <div className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-4 z-10">
          <div className="flex items-center gap-3">
             <button onClick={() => navigate('/dashboard')} className="p-2 hover:bg-gray-100 rounded-full">
                <ArrowLeft className="w-5 h-5 text-gray-600" />
             </button>
             <h1 className="font-bold text-gray-800">{sequence?.name || 'Untitled Sequence'}</h1>
          </div>
          <div className="flex items-center gap-2">
             <span className="text-xs text-green-600 font-medium bg-green-50 px-2 py-1 rounded-full">
                Auto-saved
             </span>
          </div>
        </div>

        {/* Flow Builder Canvas */}
        <div className="flex-1 relative">
          <FlowBuilder
            blocks={blocks}
            connections={connections}
            onUpdateBlock={handleUpdateBlockPos}
            onEditBlock={handleEditBlock}
            onDeleteBlock={handleDeleteBlock}
            onDuplicateBlock={() => {}}
            onCreateConnection={handleCreateConnection}
            onDeleteConnection={handleDeleteConnection}
          />
        </div>
      </div>

      {/* Edit Modal */}
      {editingBlock && (
        <EmailBlockModal
          block={editingBlock}
          onClose={() => setEditingBlock(null)}
          onSave={handleSaveBlockContent}
        />
      )}
    </div>
  );
}