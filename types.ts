
export interface FileMetadata {
  id: string;
  name: string;
  size: number;
  type: string;
  lastModified: number;
  dataUrl: string;
  status: 'pending' | 'ready';
}

export enum ViewMode {
  UPLOAD = 'UPLOAD',
  RECEIVE = 'RECEIVE',
  HISTORY = 'HISTORY'
}

export interface PeerInfo {
  id: string;
  name: string;
  deviceType: 'mobile' | 'desktop';
}
