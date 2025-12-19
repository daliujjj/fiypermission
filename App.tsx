
import React, { useState, useEffect, useRef } from 'react';
import { FileMetadata } from './types';
import FileCard from './components/FileCard';

// Use PeerJS from CDN (declared in index.html)
declare const Peer: any;

const App: React.FC = () => {
  const [files, setFiles] = useState<FileMetadata[]>([]);
  const [myId, setMyId] = useState('');
  const [sessionUrl, setSessionUrl] = useState('');
  const [connStatus, setConnStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [isDragging, setIsDragging] = useState(false);
  const [isReceiver, setIsReceiver] = useState(false);
  
  const peerRef = useRef<any>(null);
  const activeConnRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // 1. Initialize PeerJS
    const newPeer = new Peer();
    peerRef.current = newPeer;

    newPeer.on('open', (id: string) => {
      setMyId(id);
      
      // Determine if we are the one joining or the one hosting
      const targetId = window.location.hash.substring(1);
      const baseUrl = window.location.origin + window.location.pathname;
      setSessionUrl(`${baseUrl}#${id}`);
      
      if (targetId && targetId !== id) {
        console.log("Attempting to connect to target:", targetId);
        setIsReceiver(true);
        connectToPeer(targetId);
      }
    });

    // Listener for incoming connections (for the "Host/PC" side)
    newPeer.on('connection', (conn: any) => {
      console.log("Incoming connection from:", conn.peer);
      setupConnection(conn);
    });

    newPeer.on('error', (err: any) => {
      console.error('PeerJS error:', err.type, err);
      setConnStatus('error');
      if (err.type === 'peer-unavailable') {
        alert("Target device is offline or the link has expired.");
      }
    });

    return () => {
      if (peerRef.current) peerRef.current.destroy();
    };
  }, []);

  const setupConnection = (conn: any) => {
    activeConnRef.current = conn;
    setConnStatus('connecting');

    conn.on('open', () => {
      console.log("P2P Connection Established!");
      setConnStatus('connected');
      // If we are host and have files, sync them
      if (files.length > 0) {
        conn.send({ type: 'SYNC_FILES', files });
      }
    });

    conn.on('data', (data: any) => {
      if (data.type === 'SYNC_FILES') {
        setFiles(data.files);
      } else if (data.type === 'NEW_FILE') {
        setFiles(prev => [data.file, ...prev]);
      } else if (data.type === 'REMOVE_FILE') {
        setFiles(prev => prev.filter(f => f.id !== data.id));
      }
    });

    conn.on('close', () => {
      setConnStatus('idle');
      activeConnRef.current = null;
    });
  };

  const connectToPeer = (id: string) => {
    if (!peerRef.current) return;
    setConnStatus('connecting');
    const conn = peerRef.current.connect(id, {
      reliable: true
    });
    setupConnection(conn);
  };

  const broadcastFile = (file: FileMetadata) => {
    if (activeConnRef.current && activeConnRef.current.open) {
      activeConnRef.current.send({ type: 'NEW_FILE', file });
    }
  };

  const processFiles = async (newFiles: File[]) => {
    const filePromises = newFiles.map(async (file): Promise<FileMetadata> => {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.readAsDataURL(file);
      });
      const dataUrl = await base64Promise;

      const meta: FileMetadata = {
        id: Math.random().toString(36).substring(7),
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: file.lastModified,
        dataUrl,
        status: 'ready'
      };
      
      broadcastFile(meta);
      return meta;
    });

    const metadataList = await Promise.all(filePromises);
    setFiles(prev => [...metadataList, ...prev]);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) processFiles(Array.from(e.target.files));
  };

  const handleDownload = (file: FileMetadata) => {
    const link = document.createElement('a');
    link.href = file.dataUrl;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRemove = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
    if (activeConnRef.current && activeConnRef.current.open) {
      activeConnRef.current.send({ type: 'REMOVE_FILE', id });
    }
  };

  // Full screen loading for connecting state on mobile
  if (isReceiver && connStatus === 'connecting') {
    return (
      <div className="min-h-screen bg-blue-600 flex flex-col items-center justify-center text-white p-6">
        <div className="w-20 h-20 border-4 border-white/30 border-t-white rounded-full animate-spin mb-8"></div>
        <h2 className="text-2xl font-bold mb-2">Joining Session...</h2>
        <p className="text-blue-100 text-center">Establishing a secure P2P connection to your other device.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24 md:pb-0 md:pt-10 bg-slate-50 flex flex-col items-center">
      <header className="w-full max-w-4xl px-6 py-6 flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Flash<span className="text-blue-600">Transfer</span></h1>
        </div>
        
        <div className={`flex items-center gap-2 px-4 py-2 rounded-2xl border shadow-sm transition-all ${
          connStatus === 'connected' ? 'bg-green-50 border-green-100' : 'bg-white border-slate-200'
        }`}>
          <div className={`w-2.5 h-2.5 rounded-full ${
            connStatus === 'connected' ? 'bg-green-500 animate-pulse' : 
            connStatus === 'connecting' ? 'bg-amber-400 animate-bounce' : 
            'bg-slate-300'
          }`}></div>
          <span className={`text-xs font-bold uppercase tracking-wider ${
            connStatus === 'connected' ? 'text-green-700' : 'text-slate-600'
          }`}>
            {connStatus === 'connected' ? 'Connected' : 
             connStatus === 'connecting' ? 'Connecting' : 
             'Offline'}
          </span>
        </div>
      </header>

      <main className="w-full max-w-4xl px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Connection Panel */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-2">Pair Devices</h3>
            <p className="text-sm text-slate-500 mb-6">Scan to connect mobile and PC</p>
            
            <div className={`relative bg-slate-50 aspect-square rounded-2xl flex items-center justify-center mb-6 overflow-hidden border-2 transition-all p-4 ${connStatus === 'connected' ? 'border-green-100 bg-green-50/30' : 'border-slate-100'}`}>
              {sessionUrl ? (
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(sessionUrl)}`} 
                  alt="Connect QR Code" 
                  className={`w-full h-full mix-blend-multiply transition-opacity ${connStatus === 'connected' ? 'opacity-10' : 'opacity-100'}`}
                />
              ) : (
                <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              )}
              
              {connStatus === 'connected' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-green-600">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-2 pulse-blue text-green-600">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <span className="font-bold text-sm">Successfully Paired</span>
                </div>
              )}
            </div>

            <button 
              onClick={() => {
                navigator.clipboard.writeText(sessionUrl);
                alert('Connection link copied!');
              }}
              className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 text-sm font-semibold rounded-xl border border-slate-200 transition-colors mb-2"
            >
              Copy Session Link
            </button>
            <div className="flex items-center justify-center gap-2">
               <span className="text-[10px] text-slate-400 uppercase font-medium">Session ID:</span>
               <span className="text-[10px] text-slate-500 font-mono">{myId || '...'}</span>
            </div>
          </div>

          <div className="hidden lg:block bg-slate-900 rounded-3xl p-6 text-white">
            <h4 className="font-bold mb-3 flex items-center gap-2 text-blue-400">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Quick Guide
            </h4>
            <ul className="text-xs space-y-3 text-slate-400">
              <li className="flex gap-2">
                <span className="text-blue-500 font-bold">1.</span>
                Open this page on your PC.
              </li>
              <li className="flex gap-2">
                <span className="text-blue-500 font-bold">2.</span>
                Scan QR with your phone camera.
              </li>
              <li className="flex gap-2">
                <span className="text-blue-500 font-bold">3.</span>
                Select files to send instantly.
              </li>
            </ul>
          </div>
        </div>

        {/* Transfer Panel */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <div 
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => { e.preventDefault(); setIsDragging(false); if(e.dataTransfer.files) processFiles(Array.from(e.dataTransfer.files)); }}
            className={`
              relative bg-white rounded-3xl p-10 border-2 border-dashed transition-all cursor-pointer group
              ${isDragging ? 'border-blue-500 bg-blue-50/50 scale-[1.01]' : 'border-slate-200 hover:border-blue-300'}
              ${connStatus !== 'connected' ? 'opacity-40 grayscale pointer-events-none' : ''}
            `}
            onClick={() => fileInputRef.current?.click()}
          >
            <input type="file" ref={fileInputRef} className="hidden" multiple onChange={handleFileUpload} />
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform duration-300">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  {connStatus === 'connected' ? 'Drop Files Here' : 'Waiting for Pairing...'}
                </h2>
                <p className="text-slate-500 mt-1">Files are shared directly between devices</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between px-2">
              <h3 className="font-bold text-slate-800 text-lg">Active Files</h3>
              {files.length > 0 && (
                <button onClick={() => setFiles([])} className="text-xs text-slate-400 hover:text-red-500 transition-colors">Clear All</button>
              )}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {files.map(file => (
                <FileCard 
                  key={file.id} 
                  file={file} 
                  onDownload={handleDownload} 
                  onRemove={handleRemove} 
                />
              ))}
              
              {files.length === 0 && (
                <div className="col-span-full py-12 flex flex-col items-center gap-3 text-slate-300 border border-slate-100 rounded-3xl bg-white/50">
                  <div className="w-12 h-12 border-2 border-slate-100 rounded-full flex items-center justify-center opacity-50">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                    </svg>
                  </div>
                  <p className="text-sm font-medium italic">Empty queue</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Sticky Button */}
      {connStatus === 'connected' && (
        <div className="md:hidden fixed bottom-6 right-6 z-50">
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="w-16 h-16 bg-blue-600 text-white rounded-full shadow-2xl flex items-center justify-center active:scale-90 transition-transform border-4 border-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
